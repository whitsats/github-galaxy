import { chromium } from '@playwright/test'
import { writeFile, mkdir } from 'node:fs/promises'
import { createServer } from 'vite'

// A local Vite entry gives the offline camera the same Three.js build as the game.
const server = await createServer({
  configFile: false,
  server: { host: 'localhost', port: 5174 },
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage()
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await page.route('**/studio.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Studio</title>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'studio.html')
  const sheets = await page.evaluate(async () => (await import('/scripts/studio.ts')).portraits())
  const root = new URL('../public/portraits/', import.meta.url)
  await mkdir(root, { recursive: true })
  for (const [file, url] of Object.entries(sheets)) {
    if (file === '__bird_png__') {
      await writeFile(new URL('../public/bird.png', import.meta.url), Buffer.from(url.split(',')[1], 'base64'))
    } else {
      await writeFile(new URL(file + '.webp', root), Buffer.from(url.split(',')[1], 'base64'))
    }
  }
  console.log(Object.keys(sheets).length + ' portraits rendered')
} finally {
  await browser?.close()
  await server.close()
}
