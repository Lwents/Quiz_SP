// Run from the frontend folder using node designs/admin/build.mjs.
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const outDir = resolve('dist/admin-designs')
await build({
  root: resolve('designs/admin'),
  base: './',
  configFile: false,
  publicDir: false,
  plugins: [react()],
  build: { outDir, emptyOutDir: true, assetsInlineLimit: 500000 },
})
// Standalone copy for offline review. The web version keeps JS and CSS external for nginx CSP.
let html = await readFile(outDir + '/index.html', 'utf8')
for (const [tag, asset] of html.matchAll(
  /<(?:script|link) [^>]*"(\.\/assets\/[^"]+)"[^>]*>(?:<\/script>)?/g,
)) {
  const text = await readFile(outDir + '/' + asset, 'utf8')
  html = html.replace(tag, () =>
    asset.endsWith('.css')
      ? '<style>' + text + '</style>'
      : '<script type="module">' + text.replaceAll('</script', '<\\/script') + '</script>',
  )
}
await writeFile('dist/Lwent-10-dashboard-admin.html', html)
