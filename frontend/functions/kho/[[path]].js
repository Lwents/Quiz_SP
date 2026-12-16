// Serves lesson videos, slides and screenshots from the R2 bucket, so large files never touch the VPS.
export async function onRequest({ request, env, params }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
  const key = [params.path].flat().map(decodeURIComponent).join('/');
  if (!key.startsWith('bai-hoc/')) return new Response('Không tìm thấy', { status: 404 });

  const ranged = request.headers.has('range');
  const object = await env.KHO.get(key, ranged ? { range: request.headers } : undefined);
  if (!object) return new Response('Không tìm thấy', { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('accept-ranges', 'bytes');
  headers.set('cache-control', 'public, max-age=86400');
  headers.set('x-content-type-options', 'nosniff');
  let status = 200;
  let length = object.size;
  if (ranged && object.range) {
    const { suffix, offset = 0 } = object.range;
    const start = suffix !== undefined ? Math.max(object.size - suffix, 0) : offset;
    length = suffix !== undefined ? object.size - start : object.range.length ?? object.size - start;
    headers.set('content-range', `bytes ${start}-${start + length - 1}/${object.size}`);
    status = 206;
  }
  headers.set('content-length', String(length));
  return new Response(request.method === 'HEAD' ? null : object.body, { status, headers });
}
