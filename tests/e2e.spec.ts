import { test, expect, type Page } from '@playwright/test'

const planets = (page: Page) => page.locator('.atlas-world')
const focused = (page: Page) => page.locator('.focus .planet-name')
const archive = (page: Page) => page.locator('.archive')

function publicRepos(owner: string, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const name = 'world-' + String(i + 1).padStart(3, '0')
    return {
      name,
      fork: false,
      archived: false,
      html_url: 'https://github.com/' + owner + '/' + name,
      description: 'Fixture ' + name,
      created_at: new Date(Date.UTC(2023, 0, i + 1)).toISOString(),
      default_branch: 'main',
      language: count === 1 ? null : 'Python',
    }
  })
}

// Every off-site request is stubbed, including the texture on the guide's visor.
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', async (route) => {
    const { origin, hostname, pathname, searchParams } = new URL(route.request().url())
    if (origin === new URL(baseURL!).origin) return route.continue()
    const headers = { 'Access-Control-Allow-Origin': '*' }
    if (hostname === 'avatars.githubusercontent.com') {
      return route.fulfill({ path: 'public/bird.png', contentType: 'image/png', headers })
    }
    if (hostname !== 'api.github.com') return route.abort()
    const [, resource, user, repo, detail] = pathname.split('/')
    if (user === 'whitsats' && detail === 'contributors') {
      return route.fulfill({
        headers,
        json: [
          { type: 'User', login: 'tiny-star' },
          { type: 'Bot', login: 'ci-bot' },
        ],
      })
    }
    const count = user === 'many-stars' ? 103 : user === 'tiny-star' ? 1 : 0
    if (!count) return route.fulfill({ status: 404, headers, json: { message: 'Not found' } })
    if (resource === 'users' && !repo) {
      return route.fulfill({
        headers,
        json: { login: user, avatar_url: 'https://avatars.githubusercontent.com/test' },
      })
    }
    if (resource === 'users' && repo === 'repos') {
      const size = Number(searchParams.get('per_page') ?? 30)
      const offset = (Number(searchParams.get('page') ?? 1) - 1) * size
      return route.fulfill({ headers, json: publicRepos(user, count).slice(offset, offset + size) })
    }
    if (resource === 'repos' && detail === 'languages') {
      return route.fulfill({ headers, json: count === 1 ? {} : { Python: 500, Ruby: 200 } })
    }
    return route.fulfill({ headers, json: [] })
  })
})

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([])
})

test('3D journey, verifiable archive timeline and return to the same planet', async ({ page }) => {
  await page.goto('/?user=whitsats&repo=dsh-composer-pet')
  await expect(page.locator('main.ready .stage canvas')).toBeVisible()
  await expect(focused(page)).toHaveText('dsh-composer-pet')
  await page.locator('.launch').click()
  await expect(page.locator('.groundTop')).toContainText('dsh-composer-pet')
  await page.keyboard.press('e')
  const panel = archive(page)
  await expect(panel.getByRole('heading')).toHaveText('dsh-composer-pet')
  const slider = panel.getByRole('slider')
  await expect(slider).toBeEnabled()
  await slider.press('Home')
  await expect(slider).toHaveValue('0')
  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('1')
  await panel.getByRole('combobox').selectOption('created')
  await expect(panel.locator('.archive-event')).toHaveCount(1)
  await expect(panel.locator('.archive-current a')).toHaveAttribute(
    'href',
    'https://github.com/whitsats/dsh-composer-pet',
  )
  await panel.getByRole('combobox').selectOption('commit')
  await expect(panel.locator('.archive-current a')).toHaveAttribute('href', /\/commit\/[a-f0-9]+/)
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await page.locator('.groundTop button').first().click()
  await expect(focused(page)).toHaveText('dsh-composer-pet')
})

test('late language data cannot restart the landing clock', async ({ page }) => {
  let release!: () => void
  const wait = new Promise<void>((done) => {
    release = done
  })
  await page.route('**/repos/many-stars/**/languages', async (route) => {
    await wait
    await route.fallback()
  })
  await page.goto('/?user=many-stars')
  await expect(page.locator('main.ready .launch')).toBeVisible({ timeout: 25000 })
  const elapsed = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const main = document.querySelector('main')!
        const start = performance.now()
        const observer = new MutationObserver(() => {
          if (!main.classList.contains('walk')) return
          observer.disconnect()
          resolve(performance.now() - start)
        })
        observer.observe(main, { attributes: true, attributeFilter: ['class'] })
        main.querySelector<HTMLButtonElement>('.launch')!.click()
      }),
  )
  await expect(page.locator('main.flight')).toBeAttached()
  await page.waitForTimeout(820)
  release()
  expect(await elapsed).toBeLessThan(2350)
  await expect(page.locator('.locate')).toContainText('Ruby')
  await page.keyboard.press('Escape')
  await page.locator('.launch').click()
  await page.locator('.going button').click()
  await expect(page.locator('.groundTop')).toBeVisible()
})

test('100 PRs share four reversible gates, with a filtered history and a visit on foot', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/repos/many-stars/**/pulls?*', (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: Array.from({ length: 100 }, (_, i) => ({
        html_url: 'https://github.com/many-stars/world-001/pull/' + (i + 1),
        title: 'Change ' + (i + 1),
        created_at: new Date(Date.UTC(2025, 0, i + 1, 10)).toISOString(),
        closed_at: i % 3 === 0 ? null : new Date(Date.UTC(2025, 0, i + 1, 12)).toISOString(),
        merged_at: i % 3 === 1 ? new Date(Date.UTC(2025, 0, i + 1, 12)).toISOString() : null,
        head: { ref: 'feature-' + (i + 1) },
        base: { ref: 'main' },
      })),
    }),
  )
  await page.goto('/?user=many-stars&repo=world-001')
  await page.locator('main.ready .launch').click()
  await page.locator('.groundnav .gold').click()
  const panel = archive(page)
  const gates = page.locator('button[id^=gate-]')
  await expect(gates).toHaveCount(4)
  await expect(panel.locator('.archive-branch')).toContainText('#100')
  await gates.first().click()
  await expect(gates.first()).toHaveAttribute('aria-pressed', 'true')
  await panel.getByRole('button', { name: /只看本段/ }).click()
  const visible = await panel.locator('.archive-event').count()
  expect(visible).toBeGreaterThan(1)
  expect(visible).toBeLessThan(100)
  await panel.getByRole('button', { name: /查看全部河段/ }).click()
  await expect(panel.locator('.archive-event')).toHaveCount(166)
  const slider = panel.getByRole('slider')
  await slider.press('Home')
  await expect(gates).toHaveCount(1)
  await slider.press('ArrowRight')
  const branch = panel.locator('.archive-branch')
  await expect(branch).toContainText('闸门半开')
  await expect(branch).toContainText('feature-2 → main')
  const active = page.locator('button[id^=gate-][aria-pressed=true]')
  const id = await active.getAttribute('id')
  await slider.press('ArrowRight')
  await expect(branch).toContainText('汇入主河')
  await expect(active).toHaveAttribute('id', id!)
  await slider.press('ArrowRight')
  await slider.press('ArrowRight')
  await expect(branch).toContainText('干河道')
  await slider.press('ArrowLeft')
  await expect(branch).toContainText('闸门半开')
  await panel.getByRole('button', { name: '到河边' }).click()
  await expect(page.locator('.river-return')).toContainText('#3')
  await page.keyboard.press('e')
  await expect(branch).toContainText('feature-3 → main')
  await expect(branch).toContainText('闸门半开')
})

test('scrub the star chart, choose a world and restore its deep link', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await expect(planets(page)).toHaveCount(28)
  await expect
    .poll(() =>
      page
        .locator('.atlas-orb')
        .evaluateAll(
          (images) =>
            new Set(
              (images as HTMLImageElement[])
                .filter((img) => img.complete && img.naturalWidth > 0)
                .map((img) => img.src),
            ).size,
        ),
    )
    .toBe(28)
  const date = page.locator('.atlas').getByRole('slider')
  await date.press('Home')
  await expect(planets(page)).toHaveCount(1)
  await date.press('End')
  await expect(planets(page)).toHaveCount(28)
  await page.getByRole('button', { name: /^margin · / }).click()
  await expect(focused(page)).toHaveText('margin')
  await expect(page).toHaveURL(/repo=margin/)
  await page.reload()
  await expect(focused(page)).toHaveText('margin')
})

test('the default site explores public repositories without offering or requesting sign-in', async ({
  page,
}) => {
  test.skip(!!process.env.VITE_WORKER_URL, 'This check targets the static site without a Worker.')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const identityRequests: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/\/(login|callback|oauth|me|user)(\/|$)/.test(path) || request.headers().authorization) {
      identityRequests.push(path)
    }
  })
  async function expectNoSignIn() {
    const prompt = /登录|授权|sign in|log in/i
    await expect(page.locator('main')).not.toContainText(prompt)
    await expect(page.getByRole('button', { name: prompt })).toHaveCount(0)
    await expect(page.getByRole('link', { name: prompt })).toHaveCount(0)
  }
  await page.goto('/')
  await expect(focused(page)).toBeVisible()
  await expectNoSignIn()
  await page.getByRole('button', { name: '旅行设置' }).click()
  await expect(page.getByRole('dialog', { name: '旅行设置' })).toBeVisible()
  await expectNoSignIn()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByRole('button', { name: '探索宇宙', exact: true }).click()
  const username = page.getByRole('textbox', { name: 'GitHub 用户名' })
  await expect(username).toBeVisible()
  await expectNoSignIn()
  await username.fill('tiny-star')
  await username.press('Enter')
  await expect(focused(page)).toHaveText('world-001')
  await page.locator('.launch').click()
  await page.locator('.groundnav .gold').click()
  await expect(archive(page).getByRole('heading')).toHaveText('world-001')
  await expectNoSignIn()
  expect(identityRequests).toEqual([])
})

test('guest search paginates past 100 projects and loads language details on demand', async ({ page }) => {
  await page.goto('/')
  await page.locator('button.owner').click()
  const username = page.getByRole('dialog').getByRole('textbox')
  await username.fill('many-stars')
  await username.press('Enter')
  await expect(page.locator('button.owner')).toContainText('many-stars')
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await expect(planets(page)).toHaveCount(103)
  await page.locator('.atlas-list').click()
  await page.getByRole('dialog').getByRole('textbox').fill('world-007')
  await expect(page.locator('.repolist button')).toHaveCount(1)
  await page.locator('.repolist button').click()
  await expect(focused(page)).toHaveText('world-007')
  await expect(page.locator('.focus .languages')).toContainText('Ruby')
  await expect(page).toHaveURL(/user=many-stars&repo=world-007/)
  await page.getByRole('button', { name: '星图', exact: true }).click()
  const current = page.locator('.atlas-world[aria-current]')
  await expect(current.locator('.atlas-orb')).toHaveAttribute('src', /^data:image\//)
  await expect(current.locator('.atlas-caption small').last()).toHaveText('Python 71.4% · Ruby 28.6%')
})

test('zoom from the outer orbit to the full star chart, then locate and collect a creature', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('main.ready .stage canvas')).toBeVisible()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '缩小', exact: true }).click()
  await page.locator('.outer-orbit button').first().click()
  await expect(focused(page)).toHaveText('langgraph-agent-course')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '缩小', exact: true }).click()
  await page.getByRole('button', { name: '展开时间星图' }).click()
  await page.getByRole('button', { name: /^dsh-composer-pet · / }).click()
  await page.locator('.launch').click()
  await expect(page.locator('.locate small')).toHaveText(['33.7%', '33.2%', '33.1%'])
  await page.getByRole('button', { name: 'Python', exact: true }).click()
  await expect(page.locator('.toast')).toContainText('小蟒蛇')
  await page.keyboard.down('w')
  await page.keyboard.press('Space')
  await page.keyboard.up('w')
  await page.getByRole('button', { name: '语言图鉴', exact: true }).click()
  await expect(page.locator('.species .found')).toHaveCount(3)
  await expect(page.locator('.species .found').filter({ hasText: 'Python' })).toContainText('小蟒蛇')
})

test('fork history shows its origin, paginates and preserves the selected event without WebGL', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (type: string, ...args: unknown[]) {
        return type === 'webgl2' ? null : Reflect.apply(context, this, [type, ...args])
      },
    })
  })
  await page.goto('/?user=whitsats&repo=muse-gadget-sdk')
  await expect(page.locator('.flatMode .focus img')).toHaveAttribute('src', /world-.*\.webp/)
  await page.locator('.launch').click()
  await page.locator('.groundnav .gold').click()
  await expect(archive(page).getByRole('button', { name: /源自 meta\/muse-gadget-sdk/ })).toBeVisible()
  await expect(archive(page).locator('.archive-window')).toContainText('100 / 637')
  const selected = archive(page).locator('.archive-current a')
  const href = await selected.getAttribute('href')
  const older = archive(page).getByRole('button', { name: '加载更早提交' })
  const next = page.waitForRequest(/commits\?sha=[a-f0-9]{40}&per_page=100&page=2/)
  await older.click()
  await next
  await expect(older).toHaveCount(0)
  await expect(selected).toHaveAttribute('href', href!)
})

test('bookmarks and discoveries stay with the visitor when traveling to a contributor', async ({
  page,
  baseURL,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(value: string) {
          sessionStorage.setItem('copied', value)
        },
      },
    })
  })
  const url = new URL('?user=whitsats&repo=dsh-composer-pet', baseURL).href
  await page.goto(url)
  await expect(page.locator('main.ready .stage canvas')).toBeVisible()
  await page.locator('.launch').click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('收藏').click()
  await button('分享').click()
  await expect(page.getByLabel('星球链接')).toHaveValue(url)
  await button('复制链接').click()
  expect(await page.evaluate(() => sessionStorage.getItem('copied'))).toBe(url)
  await button('进入档案馆').click()
  await button('贡献者').click()
  await expect(page.locator('.archive-people button')).toHaveCount(1)
  await button('@tiny-star').click()
  await expect(page.locator('button.owner')).toContainText('tiny-star')
  await expect(focused(page)).toHaveText('world-001')
  await expect(page.locator('button.owner img')).toHaveAttribute(
    'src',
    'https://avatars.githubusercontent.com/test',
  )
  await button('图鉴').click()
  await expect(page.locator('.species .found')).toHaveCount(3)
  await page.goto(url)
  await button('星图').click()
  await expect(page.locator('.atlas-world[aria-current]')).toHaveAccessibleName(/已收藏.*已到访/)
})

test.describe('mobile with storage blocked', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })

  test('a single project without language data remains explorable', async ({ page }) => {
    await page.addInitScript(() => {
      for (const key of ['indexedDB', 'localStorage']) {
        Object.defineProperty(window, key, {
          get() {
            throw new DOMException('Blocked', 'SecurityError')
          },
        })
      }
    })
    await page.goto('/?user=tiny-star')
    await expect(focused(page)).toHaveText('world-001')
    await expect(page.locator('.neighbor')).toHaveCount(0)
    await expect(page.locator('.launch')).toBeInViewport()
    await page.locator('.launch').tap()
    await page.locator('.groundnav .gold').tap()
    await expect(archive(page).getByRole('heading')).toHaveText('world-001')
    await expect(archive(page).locator('.archive-event')).toHaveCount(1)
    await expect(archive(page).getByRole('slider')).toBeDisabled()
    await archive(page).locator('.archive-top button').tap()
    await page.locator('button.end').tap()
    await expect(page.locator('.goodbye')).toContainText('tiny-star')
    await page.locator('.goodbye .gold').tap()
    await expect(focused(page)).toBeVisible()
  })
})
