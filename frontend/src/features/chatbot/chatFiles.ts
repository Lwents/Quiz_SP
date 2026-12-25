export type PendingAttachment =
  | {
      kind: 'image';
      name: string;
      /** Compressed <=1280px JPEG data URL sent ONCE with the current turn, then freed. */
      payload: string;
      /** Tiny <=280px JPEG preview kept only in RAM for the current tab. */
      thumb: string;
      kb: number;
    }
  | {
      kind: 'file';
      name: string;
      ext: string;
      /** Extracted plain text capped at MAX_FILE_TEXT_CHARS, sent ONCE with the current turn. */
      text: string;
      kb: number;
      truncated: boolean;
    };

export const CHAT_FILE_ACCEPT =
  'image/png,image/jpeg,image/webp,.pdf,.docx,.txt,.md,.csv,.json,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.c,.cpp,.h,.java,.rs,.sql,.sh,.bat,.ps1,.cfg,.ini,.log,.yaml,.yml';

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024;
const MAX_PAYLOAD_CHARS = 1_150_000;
const MAX_FILE_TEXT_CHARS = 10_000;

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'csv', 'json', 'xml', 'html', 'htm', 'css', 'js', 'jsx', 'ts', 'tsx',
  'py', 'c', 'cpp', 'h', 'hpp', 'java', 'rs', 'sql', 'sh', 'bat', 'ps1', 'cfg',
  'ini', 'log', 'yaml', 'yml', 'conf', 'env',
]);

function drawScaledJpeg(picture: ImageBitmap, maxSide: number, quality: number): string {
  const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

async function prepareImage(file: File): Promise<PendingAttachment> {
  const bitmap = await createImageBitmap(file);
  try {
    let payload = drawScaledJpeg(bitmap, 1280, 0.78);
    if (payload.length > MAX_PAYLOAD_CHARS) {
      payload = drawScaledJpeg(bitmap, 960, 0.68);
    }
    if (payload.length > MAX_PAYLOAD_CHARS) {
      throw new Error('Ảnh sau nén vẫn quá nặng. Bạn hãy cắt gọn vùng lỗi rồi gửi lại.');
    }
    const thumb = drawScaledJpeg(bitmap, 280, 0.72);
    const kb = Math.max(1, Math.round((payload.length * 3) / 4 / 1024));
    return { kind: 'image', name: file.name || 'anh-man-hinh.jpg', payload, thumb, kb };
  } finally {
    bitmap.close();
  }
}

async function inflateBytes(compressed: Uint8Array, format: 'deflate-raw' | 'deflate'): Promise<Uint8Array> {
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  await writer.write(new Uint8Array(compressed));
  await writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

/** Zero-dependency browser DOCX text extractor (reads word/document.xml from the ZIP archive). */
async function extractDocxText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the tail.
  let eocd = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Không đọc được tệp Word (.docx) này.');

  const cdCount = view.getUint16(eocd + 10, true);
  let pos = view.getUint32(eocd + 16, true);
  for (let n = 0; n < cdCount && pos + 46 <= bytes.length; n += 1) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);
    const entryName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (entryName !== 'word/document.xml') continue;
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const rawEntry = bytes.subarray(dataStart, dataStart + compSize);
    const xmlBytes = method === 0 ? rawEntry : method === 8 ? await inflateBytes(rawEntry, 'deflate-raw') : null;
    if (!xmlBytes) throw new Error('Định dạng nén trong tệp Word không được hỗ trợ.');

    const xmlText = decoder.decode(xmlBytes);
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const paragraphs: string[] = [];
    const pNodes = doc.getElementsByTagNameNS('*', 'p');
    for (let i = 0; i < pNodes.length; i += 1) {
      const tNodes = pNodes[i].getElementsByTagNameNS('*', 't');
      let line = '';
      for (let j = 0; j < tNodes.length; j += 1) {
        line += tNodes[j].textContent ?? '';
      }
      if (line.trim()) paragraphs.push(line.trim());
    }
    return paragraphs.join('\n');
  }
  throw new Error('Không tìm thấy nội dung văn bản trong tệp Word (.docx).');
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

/** Best-effort browser PDF text extractor for standard text PDFs (no heavy library). */
async function extractPdfText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const chunks: string[] = [];

  const collectTextOps = (streamText: string) => {
    for (const m of streamText.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g)) {
      const piece = unescapePdfLiteral(m[1]).trim();
      if (piece) chunks.push(piece);
    }
    for (const m of streamText.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      const parts: string[] = [];
      for (const p of m[1].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
        parts.push(unescapePdfLiteral(p[1]));
      }
      const joined = parts.join('').trim();
      if (joined) chunks.push(joined);
    }
  };

  collectTextOps(latin1);

  // Inflate FlateDecode streams when browser supports DecompressionStream('deflate').
  if (typeof DecompressionStream !== 'undefined') {
    let offset = 0;
    while (chunks.join(' ').length < MAX_FILE_TEXT_CHARS + 2000) {
      const sIdx = latin1.indexOf('stream', offset);
      if (sIdx < 0) break;
      let start = sIdx + 6;
      if (latin1[start] === '\r' && latin1[start + 1] === '\n') start += 2;
      else if (latin1[start] === '\n') start += 1;
      const eIdx = latin1.indexOf('endstream', start);
      if (eIdx < 0) break;
      offset = eIdx + 9;
      const slice = bytes.subarray(start, eIdx);
      if (slice.length < 8 || slice.length > 2_000_000) continue;
      if (slice[0] === 0x78) {
        try {
          const inflated = await inflateBytes(slice, 'deflate');
          const text = new TextDecoder('latin1').decode(inflated);
          collectTextOps(text);
        } catch {
          // Skip non-text or non-zlib streams (fonts, images).
        }
      }
    }
  }

  const cleaned = chunks
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7E\u00C0-\u024F\u1E00-\u1EFF\n]/g, '')
    .trim();

  if (cleaned.length < 20) {
    throw new Error('Tệp PDF này dạng ảnh chụp hoặc mã hóa font — bạn hãy chụp màn hình trang cần hỏi rồi dán (Ctrl+V) vào chat nhé!');
  }
  return cleaned;
}

/** Reads an image or document file completely in the browser with strict size/char caps so nothing bloats the server. */
export async function prepareChatAttachment(file: File): Promise<PendingAttachment> {
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Tệp quá lớn (tối đa 15 MB).');
  }
  if (file.type.startsWith('image/')) {
    return prepareImage(file);
  }

  const name = file.name || 'tep-dinh-kem.txt';
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  const kb = Math.max(1, Math.round(file.size / 1024));

  let rawText = '';
  if (ext === 'docx') {
    rawText = await extractDocxText(file);
  } else if (ext === 'pdf') {
    rawText = await extractPdfText(file);
  } else if (TEXT_EXTENSIONS.has(ext) || file.type.startsWith('text/')) {
    rawText = await file.text();
  } else {
    throw new Error('Hỗ trợ ảnh (JPG, PNG, WebP), Word (.docx), PDF, và tệp văn bản/code (.txt, .md, .csv, .json, .py, .js, .sql…).');
  }

  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    throw new Error('Tệp không có nội dung văn bản để Claude đọc.');
  }
  const truncated = normalized.length > MAX_FILE_TEXT_CHARS;
  const text = truncated ? normalized.slice(0, MAX_FILE_TEXT_CHARS) : normalized;
  return { kind: 'file', name, ext: ext.toUpperCase() || 'FILE', text, kb, truncated };
}
