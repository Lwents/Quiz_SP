/** Strict allowlist SVG sanitizer and high-DPI PNG exporter for AI-drawn educational diagrams. */

const ALLOWED_TAGS = new Set([
  'svg', 'g', 'defs', 'lineargradient', 'radialgradient', 'stop', 'marker', 'clippath', 'pattern',
  'title', 'desc', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path',
  'text', 'tspan', 'textpath',
]);

const ALLOWED_ATTRS = new Set([
  'viewbox', 'width', 'height', 'preserveaspectratio', 'xmlns',
  'id', 'class', 'fill', 'fill-opacity', 'fill-rule',
  'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset',
  'stroke-linecap', 'stroke-linejoin', 'opacity', 'transform',
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'dx', 'dy', 'd', 'points',
  'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'letter-spacing',
  'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform',
  'markerwidth', 'markerheight', 'markerunits', 'refx', 'refy', 'orient',
  'marker-start', 'marker-mid', 'marker-end', 'clip-path',
  'patternunits', 'patterncontentunits',
]);

const URL_REF_ATTRS = new Set(['fill', 'stroke', 'clip-path', 'marker-start', 'marker-mid', 'marker-end']);
const SAFE_LOCAL_URL_RE = /^url\(\s*#[a-zA-Z0-9_-]+\s*\)$/;
const UNSAFE_VALUE_RE = /(javascript:|vbscript:|data:|expression\s*\(|@import|url\s*\(\s*['"]?\s*(?:https?:|\/\/))/i;

export interface SanitizedSvg {
  svg: string;
  viewBox: [number, number, number, number];
}

export function isSafeSvgTag(tagName: string): boolean {
  return ALLOWED_TAGS.has(tagName.toLowerCase());
}

export function isSafeSvgAttr(name: string, value: string): boolean {
  const lower = name.toLowerCase();
  if (lower.startsWith('on') || !ALLOWED_ATTRS.has(lower)) return false;
  const trimmed = value.trim();
  if (UNSAFE_VALUE_RE.test(trimmed)) return false;
  if (URL_REF_ATTRS.has(lower) && /url\s*\(/i.test(trimmed)) {
    return SAFE_LOCAL_URL_RE.test(trimmed);
  }
  return true;
}

export function parseViewBox(raw: string | null, widthAttr: string | null, heightAttr: string | null): [number, number, number, number] {
  if (raw) {
    const nums = raw.trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums.every((n) => Number.isFinite(n)) && nums[2] > 0 && nums[3] > 0) {
      return [nums[0], nums[1], nums[2], nums[3]];
    }
  }
  const w = Number.parseFloat(widthAttr ?? '');
  const h = Number.parseFloat(heightAttr ?? '');
  if (Number.isFinite(w) && Number.isFinite(h) && w >= 40 && h >= 40) {
    return [0, 0, Math.min(2400, w), Math.min(2400, h)];
  }
  return [0, 0, 600, 340];
}

function extractSvgSnippet(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80_000) return null;
  const start = trimmed.search(/<svg\b/i);
  if (start < 0) return null;
  const end = trimmed.toLowerCase().lastIndexOf('</svg>');
  if (end < start) return null;
  // Pre-strip script/foreignObject tags and inline event attributes before parsing
  // so strict CSP never logs a violation even on untrusted input.
  return trimmed
    .slice(start, end + 6)
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Escape bare '&' (e.g. "TCP & UDP" or "Truyền & Nhận") that would break strict XML parsing.
    .replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
}

/** Sanitizes an SVG string into safe inline markup using DOMParser and strict tag/attribute allowlists. */
export function sanitizeSvgMarkup(raw: string): SanitizedSvg | null {
  const snippet = extractSvgSnippet(raw);
  if (!snippet || typeof DOMParser === 'undefined') return null;

  const parser = new DOMParser();
  let root: Element | null = null;
  const xmlDoc = parser.parseFromString(snippet, 'image/svg+xml');
  if (xmlDoc.getElementsByTagName('parsererror').length === 0 && xmlDoc.documentElement?.tagName.toLowerCase() === 'svg') {
    root = xmlDoc.documentElement;
  } else {
    // Forgiving HTML5 SVG parser fallback for minor LLM XML typos (e.g. unclosed tags),
    // followed by the exact same strict allowlist sanitizer below.
    const htmlDoc = parser.parseFromString(`<!DOCTYPE html><html><body>${snippet}</body></html>`, 'text/html');
    const svgEl = htmlDoc.body?.querySelector('svg');
    if (svgEl) root = svgEl;
  }
  if (!root || root.tagName.toLowerCase() !== 'svg') return null;

  const cleanNode = (node: Element) => {
    for (const attr of Array.from(node.attributes)) {
      if (!isSafeSvgAttr(attr.name, attr.value)) {
        node.removeAttribute(attr.name);
      }
    }
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.COMMENT_NODE || child.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
        node.removeChild(child);
        continue;
      }
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (!isSafeSvgTag(el.tagName)) {
          node.removeChild(el);
        } else {
          cleanNode(el);
        }
      }
    }
  };

  cleanNode(root);
  const viewBox = parseViewBox(root.getAttribute('viewBox'), root.getAttribute('width'), root.getAttribute('height'));
  root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  root.setAttribute('viewBox', viewBox.join(' '));
  root.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  root.removeAttribute('width');
  root.removeAttribute('height');

  const serialized = new XMLSerializer().serializeToString(root);
  if (!serialized || serialized.length > 90_000) return null;
  return { svg: serialized, viewBox };
}

/** Exports sanitized SVG markup as a crisp 2x PNG download in the browser. */
export async function exportSvgToPng(
  svgMarkup: string,
  viewBox: [number, number, number, number],
  fileName: string,
): Promise<void> {
  const [, , vbW, vbH] = viewBox;
  const scale = 2;
  const width = Math.min(2400, Math.max(400, Math.round(vbW * scale)));
  const height = Math.min(2400, Math.max(240, Math.round(vbH * scale)));

  const sizedSvg = svgMarkup.replace(
    /^<svg\b/,
    `<svg width="${width}" height="${height}"`,
  );
  const blob = new Blob([sizedSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không xuất được PNG từ sơ đồ SVG.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ canvas 2D.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Không tạo được tệp PNG.'))), 'image/png');
    });
    const downloadUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `${fileName.replace(/[^a-zA-Z0-9\u00C0-\u1EFF_-]+/g, '-').replace(/^-+|-+$/g, '') || 'so-do-minh-hoa'}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 5000);
  } finally {
    URL.revokeObjectURL(url);
  }
}
