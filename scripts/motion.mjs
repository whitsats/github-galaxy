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
  // A deep link can render a preview of the chart while building its planets.
  // FROM_BASE=1 exercises the first chart open without that preview.
  const fromBase = process.env.FROM_BASE === '1'
  if (!fromBase) {
    url.searchParams.set('user', 'whitsats')
    url.searchParams.set('repo', process.env.REPO || 'dsh-composer-pet')
  }
  await page.goto(url.href)
  if (fromBase) {
    await page.waitForSelector('#cabinPin')
    await page.locator('.cover-go').click()
    await page.waitForSelector('.arrive-hero')
  } else {
    await page.waitForSelector('.ready .launch')
  }
  await page.waitForTimeout(2200)
  const results = await page.evaluate(async (fromBase) => {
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
      // Include a stall that crosses the end of the requested observation window.
      await new Promise((resolve) => requestAnimationFrame(resolve))
      long.push(...obs.takeRecords())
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
    if (!fromBase) {
      await at('next', '.next', 1300)
      await at('prev', '.prev', 1400)
      await at('flight', '.launch', 2460)
      await at('archive room', '.groundnav .gold', 1400)
      await at('timeline', '#room-timeline', 1300)
      await at('close', '.archive-top button', 1100)
      await at('leave room', '.room-top button', 750)
      await at('return', '.groundTop button', 1150)
    }
    await at('atlas', fromBase ? '.arrive-hero .gold' : '.dock button', 1800)
    if (!document.querySelector('.atlas-world[aria-current]')) throw Error('Chart did not open')
    await at('exit atlas', '.atlas-x', 1100)
    if (fromBase) {
      await at('reopen atlas', '.arrive-hero .gold', 1000)
      await at('exit again', '.atlas-x', 1100)
    } else {
      await at('second flight', '.launch', 2200)
      await at('farewell', '.end', 1800)
    }
    await at('return to base', fromBase ? '.arrive-hero .glass' : '.goodbye .gold', 2200)
    if (!document.querySelector('.cover-go') || !document.querySelector('#cabinPin')?.offsetWidth)
      throw Error('Return to base did not finish')
    obs.disconnect()
    cancelAnimationFrame(raf)
    return rows
  }, fromBase)
  console.log(url.href)
  console.table(results)
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
}
