import { chromium } from '@playwright/test'

// A repeatable local measurement, not a frame-rate assertion on CI hardware.
// Run against the production preview after building with npm run build.
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 720 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  const url = new URL(process.env.PREVIEW_URL || 'http://localhost:4173/')
  url.searchParams.set('user', 'whitsats')
  url.searchParams.set('repo', process.env.REPO || 'dsh-composer-pet')
  await page.goto(url.href)
  await page.waitForSelector('.ready .launch')
  await page.waitForTimeout(2200)
  const results = await page.evaluate(async () => {
    const frames = [],
      long = [],
      rows = []
    const wait = (ms) => new Promise((r) => setTimeout(r, ms))
    let raf
    function frame(t) {
      frames.push(t)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const obs = new PerformanceObserver((es) => long.push(...es.getEntries()))
    obs.observe({ type: 'longtask' })
    async function at(name, selector, ms) {
      const start = performance.now()
      if (selector) {
        const button = document.querySelector(selector)
        if (!button) throw Error('Missing control ' + selector)
        button.click()
      }
      await wait(ms)
      const intervals = frames
        .map((f, i) => f - frames[i - 1])
        .filter((d, i) => frames[i] >= start && Number.isFinite(d))
      const blocks = long.filter((t) => t.startTime >= start - 4)
      rows.push({
        stage: name,
        frames: intervals.length,
        maxMs: Math.round(Math.max(...intervals)),
        slowFrames: intervals.filter((d) => d >= 50).length,
        longTasks: blocks.length,
      })
    }
    await at('idle', null, 1200)
    await at('next', '.next', 1300)
    await at('prev', '.prev', 1400)
    await at('flight', '.launch', 2460)
    await at('archive', '.groundnav .gold', 1300)
    await at('close', '.archive-top button', 1100)
    await at('return', '.groundTop button', 1150)
    await at('atlas', '.dock button', 800)
    await at('exit atlas', '.atlas-x', 1100)
    await at('second flight', '.launch', 2200)
    await at('farewell', '.end', 1800)
    await at('restart', '.goodbye .gold', 1150)
    obs.disconnect()
    cancelAnimationFrame(raf)
    return rows
  })
  console.log(url.href)
  console.table(results)
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
}
