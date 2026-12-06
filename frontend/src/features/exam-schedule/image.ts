/** Shrink a photo in the browser so the upload stays small (the server accepts up to about 2 MB). */
const MAX_CHARS = 1_800_000;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh này.')); };
    img.src = url;
  });
}

export async function imageToDataUrl(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Hãy chọn một tệp ảnh (PNG, JPG hoặc WebP).');
  const img = await loadImage(file);
  let side = 2000;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không xử lý được ảnh.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.5, 0.88 - attempt * 0.07));
    if (dataUrl.length <= MAX_CHARS) return dataUrl;
    side = Math.round(side * 0.8);
  }
  throw new Error('Ảnh quá lớn. Hãy chụp lại gần hơn hoặc cắt riêng phần lịch thi.');
}
