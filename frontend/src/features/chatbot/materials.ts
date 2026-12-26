import { prepareChatAttachment } from './chatFiles';

export type Source = { ref?: string; title: string; path?: string; excerpt: string };
export type DocumentData = { name: string; parts: string[] };
const MAX_TEXT = 600000;
const CHUNK = 850;

export async function extractDocument(file: File): Promise<DocumentData> {
  if (file.size > 24 * 1024 * 1024) throw Error('Thư viện nhận tệp tối đa 24 MB.');
  const parts: string[] = [];
  let size = 0;
  function add(raw: string, page?: number) {
    const text = raw.replace(/\s+/g, ' ').trim();
    size += text.length;
    if (size > MAX_TEXT) throw Error('Tài liệu quá dài. Hãy tách thành từng chương dưới 600.000 ký tự.');
    for (let i = 0; i < text.length; i += CHUNK - 120) {
      parts.push((page ? 'Trang ' + page + ' · ' : '') + text.slice(i, i + CHUNK));
      if (i + CHUNK >= text.length) break;
    }
  }
  if (/\.pdf$/i.test(file.name)) {
    const [pdf, worker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?worker&url'),
    ]);
    pdf.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false });
    try {
      const doc = await task.promise;
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const text = await page.getTextContent();
        add(text.items.map((t) => ('str' in t ? t.str : '')).join(' '), i);
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } else {
    const data = await prepareChatAttachment(file, MAX_TEXT + 1);
    if (data.kind === 'file') add(data.text);
  }
  if (!parts.length) throw Error('Không có văn bản để tra cứu. PDF dạng ảnh cần nhận dạng chữ trước.');
  return { name: file.name, parts };
}

// Separate databases keep account libraries isolated on shared browsers.
export function library(
  user: string,
  action: 'list' | 'put' | 'remove',
  item?: DocumentData,
): Promise<DocumentData[]> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('lwent-materials:' + user, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('docs', { keyPath: 'name' });
    req.onerror = () => reject(Error('Không mở được thư viện trên thiết bị này.'));
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('docs', action === 'list' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('docs');
      if (action === 'put' && item) store.put(item);
      if (action === 'remove' && item) store.delete(item.name);
      const list = store.getAll();
      tx.oncomplete = () => {
        db.close();
        resolve(list.result);
      };
      tx.onabort = () => {
        db.close();
        reject(Error('Không lưu được thư viện. Hãy kiểm tra dung lượng.'));
      };
    };
  });
}

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
export function passages(docs: DocumentData[], query: string): Source[] {
  const terms = [...new Set(normalize(query).match(/[a-z0-9]{2,}/g))]
    .filter(
      (t) =>
        ![
          'cho',
          'toi',
          'cua',
          'trong',
          'hay',
          'giai',
          'thich',
          'the',
          'nao',
          'gi',
          've',
          'voi',
          'minh',
          'la',
          'tai',
          'lieu',
        ].includes(t),
    )
    .slice(0, 16);
  if (!terms.length) return [];
  const ranked = docs
    .flatMap((doc) =>
      doc.parts.map((excerpt, i) => {
        const text = ' ' + normalize(excerpt).replace(/[^a-z0-9]+/g, ' ') + ' ';
        const hits = terms.filter((t) => text.includes(' ' + t + ' ')).length;
        return {
          score: hits + (hits && text.includes(terms.join(' ')) ? 2 : 0),
          title: doc.name,
          excerpt,
          i,
        };
      }),
    )
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, 3).map(({ title, excerpt }) => ({ title, excerpt }));
}
