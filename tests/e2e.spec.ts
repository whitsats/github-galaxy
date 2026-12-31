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
  await expect(panel).toBeHidden()
  await page.locator('#room-timeline').click()
  await expect(panel.getByRole('heading')).toHaveText('dsh-composer-pet')
  await expect(panel.getByRole('heading')).toHaveCSS('overflow-y', 'hidden')
  await expect(panel.getByRole('heading')).toHaveCSS('-webkit-line-clamp', '2')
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
  await expect(page.locator('#room-timeline')).toBeVisible()
  await page.keyboard.press('Escape')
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
  await page.locator('#room-timeline').click()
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
  await page.locator('#room-timeline').click()
  await expect(branch).toContainText('feature-3 → main')
  await expect(branch).toContainText('闸门半开')
})

test('scrub the star chart, choose a world and restore its deep link', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '星码漫游' })).toBeVisible()
  await page.getByRole('button', { name: '选择小脸：软萌橘猫' }).click()
  await page.getByRole('button', { name: '启航出发' }).click()
  await expect(page.getByRole('heading', { name: '欢迎来到 whitsats 的星系！' })).toBeVisible()
  await page.getByRole('button', { name: '展开 3D 星图' }).click()
  await expect(planets(page)).toHaveCount(28)
  // Closing the Star Chart via its top-right close button returns cleanly to the Host Star Port.
  await page.locator('.atlas-x').click()
  await expect(page.getByRole('heading', { name: '欢迎来到 whitsats 的星系！' })).toBeVisible()
  await page.getByRole('button', { name: '展开 3D 星图' }).click()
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
  await page.getByRole('button', { name: /^margin · / }).click({ force: true })
  await expect(focused(page)).toHaveText('margin')
  await expect(page).toHaveURL(/repo=margin/)
  await page.reload()
  await expect(focused(page)).toHaveText('margin')
})

test('guests explore public repositories without identity requests and can opt into a personal token', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const identityRequests: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/\/(user|graphql)(\/|$)/.test(path) || request.headers().authorization) {
      identityRequests.push(path)
    }
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '星码漫游' })).toBeVisible()
  // Base canvas never nags for login/token before the user opens a modal.
  await expect(page.locator('main')).not.toContainText(/登录|授权|sign in|log in/i)
  await page.getByRole('button', { name: '旅行设置' }).click()
  await expect(page.getByRole('dialog', { name: '旅行设置' })).toBeVisible()
  // Connecting a personal token is opt-in.
  await page.getByRole('button', { name: /GitHub Token 授权/ }).click()
  const tokenDialog = page.getByRole('dialog', { name: 'GitHub Token 授权' })
  await expect(tokenDialog).toBeVisible()
  await expect(tokenDialog.locator('a.token-link')).toHaveAttribute(
    'href',
    /github\.com\/settings\/personal-access-tokens\/new\?name=CodeOrbit&starring=write$/,
  )
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  const username = page.getByRole('textbox', { name: '目的地 GitHub 用户名' })
  await expect(username).toBeVisible()
  await username.fill('tiny-star')
  await username.press('Enter')
  await expect(page.getByRole('heading', { name: '欢迎来到 tiny-star 的星系！' })).toBeVisible()
  await page.getByRole('button', { name: '展开 3D 星图' }).click()
  await page.getByRole('button', { name: /^world-001 · / }).click({ force: true })
  await expect(focused(page)).toHaveText('world-001')
  await page.locator('.launch').click()
  await page.locator('.groundnav .gold').click()
  await page.locator('#room-timeline').click()
  await expect(archive(page).getByRole('heading')).toHaveText('world-001')
  expect(identityRequests).toEqual([])
})

test('keyboard navigation stays inside the active dialog and restores focus on close', async ({ page }) => {
  await page.goto('/')
  const trigger = page.getByRole('button', { name: '旅行设置' })
  await trigger.press('Enter')
  const modal = page.getByRole('dialog')
  const close = modal.getByRole('button', { name: '关闭', exact: true })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(modal.locator(':focus')).toHaveCount(1)
  await expect(close).not.toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await modal.getByRole('button', { name: /GitHub Token 授权/ }).press('Enter')
  await expect(modal.locator('.token-input input')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})

test('an invalid direct target returns to a usable launch form', async ({ page }) => {
  await page.goto('/?user=%40')
  await expect(page.getByRole('alert')).toContainText('GitHub 用户名')
  await page.locator('.cover-input input').fill('whitsats')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.cover-go')).toBeEnabled()
})

const profile = { login: 'traveler', avatar_url: 'https://avatars.githubusercontent.com/test' }

async function signedInGalaxy(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem('galaxy_github_token_session', 'fixture')
    const phases: string[] = []
    new MutationObserver(() => {
      const main = document.querySelector('main')
      if (!main) return
      for (const phase of ['depart', 'arrive', 'bye'])
        if (main.classList.contains(phase)) phases.push(phase)
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
    Object.assign(window, { phases })
  })
  await page.route('https://api.github.com/user', (r) => r.fulfill({ headers: cors, json: profile }))
  await page.route('https://api.github.com/graphql', (r) => {
    const login = r.request().postDataJSON().variables.login.toLowerCase()
    const nodes = publicRepos(login, 3).map((repo, i) => ({
      name: repo.name,
      url: repo.html_url,
      createdAt: repo.created_at,
      isEmpty: i === 2,
      languages: { totalSize: 100, edges: [{ node: { name: 'Python' }, size: 100 }] },
      releases: { nodes: [] },
    }))
    return r.fulfill({
      headers: cors,
      json: { data: { user: { login, avatarUrl: profile.avatar_url, repositories: { nodes } } } },
    })
  })
  await page.route('**/repos/traveler/**/contributors*', (r) =>
    r.fulfill({
      headers: cors,
      json: [
        { login: 'tiny-star', type: 'User', contributions: 10 },
        { login: 'Traveler', type: 'User', contributions: 7 },
      ],
    }),
  )
}

test('signed-in pilots open their own atlas and visit their planet without a second pilot or sendoff', async ({
  page,
}) => {
  await signedInGalaxy(page)
  await page.goto('/')
  await expect(page.locator('.cover-quick')).toContainText('traveler')
  const target = page.getByRole('textbox', { name: '目的地 GitHub 用户名' })
  await target.fill('TRAVELER')
  await target.press('Enter')
  await expect(page.locator('.atlas-home')).toBeInViewport()
  await expect(planets(page)).toHaveCount(3)
  await page.locator('.atlas-world[aria-label*="world-002"]').press('Enter')
  await expect(focused(page)).toHaveText('world-002')
  await expect(page.locator('.welcome')).toContainText('欢迎回到自己的宇宙')
  await page.locator('.launch').click()
  await page.locator('.groundnav .gold').click()
  await expect(page.locator('.room-name')).toHaveText(['@tiny-star'])
  await page.locator('#room-crew').click()
  await expect(page.locator('.crew-card').first()).toContainText('7 次贡献')
  await expect(page.locator('.crew-card').first()).toContainText('星系主人')
  await page.keyboard.press('Escape')
  await page.locator('.room-top button').click()
  await page.locator('button.end').click()
  await expect(page.locator('#cabinPin')).toBeVisible()
  expect(await page.evaluate(() => Reflect.get(window, 'phases'))).toEqual([])
  await page.goto('/?user=traveler')
  await page.locator('.atlas-home').press('Enter')
  await expect(page.locator('#cabinPin')).toBeVisible()
  expect(await page.evaluate(() => Reflect.get(window, 'phases'))).toEqual([])
})

test('empty archives seat a visiting host, while a self deep link skips the atlas and the duplicate', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await signedInGalaxy(page)
  for (const owner of ['another', 'traveler']) {
    await page.goto('/?user=' + owner + '&repo=world-003')
    await page.locator('main.ready .launch').click()
    await page.keyboard.press('e')
    await expect(page.locator('#room-crew')).toBeVisible()
    await expect(page.locator('.room-host')).toHaveCount(owner === 'traveler' ? 0 : 1)
    await page.locator('#room-crew').click()
    await expect(page.locator('.crew-card')).toHaveCount(owner === 'traveler' ? 0 : 1)
  }
})

test('the host stays available through a rate limit, and retry restores their contribution record', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let tries = 0
  await page.route('**/repos/whitsats/margin/contributors*', (r) =>
    ++tries === 1
      ? r.fulfill({ headers: cors, status: 429, json: {} })
      : r.fulfill({ headers: cors, json: [{ login: 'Whitsats', type: 'User', contributions: 23 }] }),
  )
  await page.goto('/?user=whitsats&repo=margin')
  await page.locator('.ready .launch').click()
  await page.locator('.groundnav .gold').click()
  await expect(page.locator('.room-host')).toContainText('@whitsats')
  await page.locator('.crew-switch').getByText('重试').click()
  await expect(page.locator('.room-host')).toHaveAttribute('title', /23 次贡献/)
  await page.locator('#room-crew').click()
  await expect(page.locator('.crew-card')).toHaveCount(1)
  await expect(page.locator('.crew-card')).toContainText('23 次贡献')
  expect(tries).toBe(2)
})
const cors = { 'Access-Control-Allow-Origin': '*' }

test('connecting a token after a rate limit replays the exact deep link, then logout clears it', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('https://api.github.com/users/sky', (route) =>
    route.fulfill({ status: 429, headers: cors, json: {} }),
  )
  await page.route('https://api.github.com/user', (route) =>
    route.fulfill({ headers: cors, json: profile }),
  )
  await page.route('https://api.github.com/graphql', (route) => {
    const login = route.request().postDataJSON().variables.login
    const nodes = publicRepos(login, 2).map((repo) => ({
      name: repo.name,
      url: repo.html_url,
      createdAt: repo.created_at,
      languages: { totalSize: 0, edges: [] },
    }))
    return route.fulfill({
      headers: cors,
      json: { data: { user: { login, avatarUrl: profile.avatar_url, repositories: { nodes } } } },
    })
  })
  await page.goto('/?user=sky&repo=world-001')
  await page.locator('.token-rescue').click()
  await page.locator('.token-input input').fill('test-placeholder')
  await page.getByRole('button', { name: '连接并重试' }).click()
  await expect(focused(page)).toHaveText('world-001')
  await expect(page.locator('.owner')).toContainText('sky')
  await expect(page).toHaveURL(/\?user=sky&repo=world-001$/)
  const tokenSaved = () =>
    page.evaluate(() => [
      !!localStorage.getItem('galaxy_github_token_local'),
      !!sessionStorage.getItem('galaxy_github_token_session'),
    ])
  expect(await tokenSaved()).toEqual([false, true])
  await page.getByRole('button', { name: '旅行设置' }).click()
  await page.getByRole('button', { name: /@traveler/ }).click()
  await page.getByRole('button', { name: '清除 Token' }).click()
  expect(await tokenSaved()).toEqual([false, false])
})

test('closing the token dialog cancels verification without dismissing the next dialog', async ({
  page,
}) => {
  const pending = Promise.withResolvers<void>()
  const response = Promise.withResolvers<void>()
  await page.route('https://api.github.com/user', async (route) => {
    pending.resolve()
    await response.promise
    await route.fulfill({ headers: cors, json: profile })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '旅行设置' }).click()
  await page.getByRole('button', { name: /GitHub Token 授权/ }).click()
  await page.locator('.token-input input').fill('test-placeholder')
  await page.locator('.token-check input').check()
  await page.getByRole('button', { name: '验证并连接' }).click()
  await pending.promise
  const cancelled = page.waitForEvent('requestfailed', (req) => req.url() === 'https://api.github.com/user')
  await page.keyboard.press('Escape')
  await page.locator('.cabin-entry').click()
  response.resolve()
  await cancelled
  await expect(page.locator('.panel-collection')).toBeVisible()
  await expect(page.locator('.passport-stats strong').first()).toHaveText('0')
  expect(await page.evaluate(() => !!localStorage.getItem('galaxy_github_token_local'))).toBe(false)
})

test('a straight walk past the bird and a click on the rocket both reach the boarding bridge', async ({
  page,
}) => {
  const bridge = page.locator('.base-walk-hint').filter({ hasText: '已走到登船桥' })
  await page.goto('/')
  await expect(page.locator('#cabinPin')).toBeVisible()
  await page.keyboard.down('d')
  await expect(bridge).toBeVisible()
  await page.keyboard.up('d')
  await page.reload()
  await expect(page.locator('#cabinPin')).toBeVisible()
  await page.mouse.click(1044, 435)
  await expect(bridge).toBeVisible()
  await page.keyboard.press('e')
  await expect(page.locator('.arrive-hero')).toBeVisible()
})

test('real canvas clicks reach the bird, collection cabin and residents', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('#cabinPin')).toBeVisible()
  // The 1366 × 768 camera is stationary in reduced motion. Exercise actual ray casting.
  await page.mouse.click(742, 494)
  await expect(page.locator('.toast')).toContainText('W 帽小鸟')
  await page.mouse.click(352, 498)
  await expect(page.locator('.room-stop')).toHaveCount(4)
  await expect(page.locator('#room-badges')).toBeVisible()
  // The floating medal itself has a hit area separate from the label.
  await page.mouse.click(538, 246)
  await expect(page.locator('.panel-collection')).toBeVisible()
  await expect(page.locator('.passport-badges')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#room-album')).toBeVisible()
  // Pressing a projected room label must not shift it toward (0,0) via global button:active scale.
  const speciesTag = page.locator('#room-species')
  const beforePress = await speciesTag.boundingBox()
  expect(beforePress).not.toBeNull()
  await page.mouse.move(beforePress!.x + beforePress!.width / 2, beforePress!.y + beforePress!.height / 2)
  await page.mouse.down()
  const duringPress = await speciesTag.boundingBox()
  await page.mouse.up()
  expect(duringPress).not.toBeNull()
  expect(Math.abs(duringPress!.x - beforePress!.x)).toBeLessThan(1)
  expect(Math.abs(duringPress!.y - beforePress!.y)).toBeLessThan(1)
  await expect(page.locator('.panel-collection')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#room-album')).toBeVisible()
  await page.keyboard.down('w')
  await expect(page.locator('.room-help .gold')).toBeVisible()
  await page.keyboard.up('w')
  await page.keyboard.press('e')
  await expect(page.locator('.panel-collection')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.locator('#cabinPin')).toBeVisible()
  await page.goto('/?user=whitsats&repo=dsh-composer-pet')
  await page.locator('.ready .launch').click()
  await expect(page.locator('.groundnav')).toBeVisible()
  await page.mouse.click(258, 556)
  await expect(page.locator('.critter-bubble')).toContainText('小蟒蛇')
  await expect(page.locator('.critter-bubble')).toContainText('新发现')
})

test('archive seats change groups, search across pages and return to the planet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const calls: number[] = []
  await page.route('**/repos/whitsats/margin/contributors*', async (route) => {
    const params = new URL(route.request().url()).searchParams
    const n = Number(params.get('page'))
    calls.push(n)
    const people = Array.from({ length: 107 }, (_, i) => ({
      login: 'author-' + (i + 1),
      type: 'User',
      contributions: 111 - i,
      avatar_url: 'https://avatars.githubusercontent.com/u/' + i,
    }))
    await route.fulfill({ headers: cors, json: people.slice((n - 1) * 100, n * 100) })
  })
  await page.goto('/?user=whitsats&repo=margin')
  await page.locator('.ready .launch').click()
  await page.locator('.groundnav .gold').click()
  const seats = page.locator('.room-name')
  await expect(archive(page)).toBeHidden()
  await expect(seats).toHaveText(['星系主人@whitsats', '@author-1', '@author-2'])
  await seats.first().click()
  await expect(page.locator('.room-overlay')).toBeVisible()
  await page.getByRole('button', { name: '近看同伴' }).click()
  await expect(page.locator('#room-timeline')).toBeHidden()
  await expect(seats.last()).toBeInViewport()
  await page.getByRole('button', { name: '回到全景' }).click()
  await expect(page.locator('#room-timeline')).toBeVisible()
  await page.getByLabel('下一组贡献者').click()
  await expect(seats.first()).toHaveText('@author-3')
  await page.getByLabel('选择贡献者分组').selectOption('33')
  await expect(seats).toHaveText(['@author-99', '@author-100'])
  await page.locator('.crew-switch').getByText('加载更多').click()
  await expect(seats).toHaveText(['@author-99', '@author-100', '@author-101'])
  await page.locator('.crew-switch').getByText('名单 · 108').click()
  await expect(archive(page).getByRole('tab', { name: /贡献者/ })).toHaveAttribute('aria-selected', 'true')
  await expect(archive(page).locator('.archive-timeline')).toHaveCount(0)
  await expect(page.locator('.crew-card')).toHaveCount(9)
  await expect(page.locator('.crew-card canvas')).toHaveCount(9)
  const portraits = page.locator('.crew-card canvas')
  await expect
    .poll(() =>
      portraits.evaluateAll(
        (cards: HTMLCanvasElement[]) =>
          cards.filter((c) => c.getContext('2d')?.getImageData(c.width / 2, c.height / 3, 1, 1).data[3])
            .length,
      ),
    )
    .toBe(9)
  await page.locator('.crew-profile').first().click()
  await expect(archive(page)).toBeVisible()
  await page.getByLabel('下一页贡献者').click()
  await expect(page.locator('.crew-card').first()).toContainText('@author-9')
  await page.getByLabel('查找贡献者').fill('@AUTHOR-106')
  await expect(page.locator('.crew-card')).toHaveCount(1)
  await page.getByLabel('在室内见 @author-106').click()
  await expect(seats).toHaveText(['@author-105', '@author-106', '@author-107'])
  await page.locator('#room-timeline').click()
  await expect(archive(page).getByRole('tab', { name: /仓库时间线/ })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(archive(page).locator('.archive-people')).toHaveCount(0)
  await expect(archive(page).getByRole('slider')).toBeVisible()
  await archive(page)
    .getByRole('tab', { name: /贡献者/ })
    .click()
  await expect(archive(page).locator('.archive-timeline')).toHaveCount(0)
  await expect(archive(page).locator('.archive-people')).toBeVisible()
  await archive(page)
    .getByRole('tab', { name: /仓库时间线/ })
    .click()
  await expect(archive(page).getByRole('slider')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(seats.last()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.groundTop')).toContainText('margin')
  expect(calls).toEqual([1, 2])
})

test('popular routes filter, land, skip visited stops and open a full owner map on demand', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let catalogs = 0
  page.on('request', (req) => {
    if (new URL(req.url()).pathname === '/users/many-stars/repos') catalogs++
  })
  await page.route('**/search/repositories*', async (route) => {
    const filtered = new URL(route.request().url()).searchParams.get('q')!.includes('language:Python')
    const items = publicRepos('many-stars', filtered ? 3 : 5).map((repo, i) => ({
      ...repo,
      owner: { login: 'many-stars' },
      created_at: new Date().toISOString(),
      stargazers_count: 50 - i,
    }))
    await route.fulfill({ headers: cors, json: { items } })
  })
  await page.goto('/')
  await page.locator('.route-entry').click()
  await expect(page.locator('.route-list li')).toHaveCount(5)
  await page.getByLabel('航线语言').selectOption('Python')
  await expect(page.locator('.route-list li')).toHaveCount(3)
  await page.getByLabel('前往 many-stars/world-001').click()
  await expect(page.locator('.groundTop')).toContainText('world-001')
  await page.locator('.route-next').click()
  await expect(page.locator('.groundTop')).toContainText('world-002')
  await page.locator('.route-controls button').first().click()
  await expect(page.locator('.route-list')).toContainText('已踏足')
  await expect(page.locator('.route-list [aria-current]')).toContainText('world-002')
  await page.getByRole('button', { name: '随机出发' }).click()
  await expect(page.locator('.groundTop')).toContainText('world-003')
  await page.getByRole('button', { name: '换条航线' }).click()
  expect(catalogs).toBe(0)
  await page.locator('.route-owner').click()
  await expect(focused(page)).toHaveText('world-003')
  expect(catalogs).toBe(2)
})

test('guest search paginates past 100 projects and loads language details on demand', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?user=whitsats')
  await page.locator('button.owner').click()
  const username = page.getByRole('dialog').getByRole('textbox')
  await username.fill('many-stars')
  await username.press('Enter')
  await expect(page.locator('button.owner')).toContainText('many-stars')
  await page.getByRole('button', { name: '展开 3D 星图' }).click()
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
  await page.goto('/?user=whitsats')
  await expect(page.locator('main.ready .stage canvas')).toBeVisible()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '缩小', exact: true }).click()
  await page.locator('.outer-orbit button').first().click()
  await expect(focused(page)).toHaveText('langgraph-agent-course')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '缩小', exact: true }).click()
  await page.getByRole('button', { name: '展开时间星图' }).click()
  await page.getByRole('button', { name: /^dsh-composer-pet · / }).click({ force: true })
  await page.locator('.launch').click()
  await expect(page.locator('.locate small')).toHaveText(['33.7%', '33.2%', '33.1%'])
  await page.getByRole('button', { name: 'Python', exact: true }).click()
  await expect(page.locator('.toast')).toContainText('小蟒蛇')
  await page.keyboard.down('w')
  await page.keyboard.press('Space')
  await page.keyboard.up('w')
  // Collection Cabin is exclusively accessed back in Base after ending the journey.
  await page.locator('button.end').click()
  await page.getByRole('button', { name: '返回我的基地' }).click()
  await page.locator('header .cabin-entry').click()
  await page.getByRole('tab', { name: /语言小生物/ }).click()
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
  const pageTwo = /\/repos\/whitsats\/muse-gadget-sdk\/commits\?sha=[a-f0-9]{40}&per_page=100&page=2$/
  await page.route(pageTwo, (route) => {
    const sha = 'a'.repeat(40)
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: [
        {
          sha,
          html_url: 'https://github.com/whitsats/muse-gadget-sdk/commit/' + sha,
          commit: { message: 'Earlier commit', committer: { date: '2025-01-01T00:00:00Z' } },
        },
      ],
    })
  })
  await older.click()
  // The button also changes its name while fetching. Wait for the new row first.
  await expect(archive(page).locator('.archive-window')).toContainText('101 / 637')
  await expect(older).toHaveCount(0)
  await expect(selected).toHaveAttribute('href', href!)
  await archive(page)
    .getByRole('tab', { name: /贡献者/ })
    .click()
  await expect(archive(page).locator('.archive-timeline')).toHaveCount(0)
  await expect(page.locator('.crew-card svg.crew-suit')).toHaveCount(2)
  await expect(page.locator('.crew-card canvas')).toHaveCount(0)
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
  await page.locator('#room-crew').click()
  await expect(archive(page).locator('.archive-timeline')).toHaveCount(0)
  await expect(page.locator('.crew-card')).toHaveCount(2)
  await expect(page.locator('.archive-people button')).toHaveCount(1)
  await button('@tiny-star').click()
  await expect(page.getByRole('heading', { name: '欢迎来到 tiny-star 的星系！' })).toBeVisible()
  await expect(page.locator('button.owner')).toContainText('tiny-star')
  await expect(page.locator('button.owner img')).toHaveAttribute(
    'src',
    'https://avatars.githubusercontent.com/test',
  )
  await page.getByRole('button', { name: '展开 3D 星图' }).click()
  await page.getByRole('button', { name: /^world-001 · / }).click({ force: true })
  await expect(focused(page)).toHaveText('world-001')
  await page.locator('.dock .dock-end').click()
  await page.getByRole('button', { name: '返回我的基地' }).click()
  await page.locator('header .cabin-entry').click()
  await page.getByRole('tab', { name: /语言小生物/ }).click()
  await expect(page.locator('.species .found')).toHaveCount(3)
  await page.goto(url)
  await button('星图').click()
  await expect(page.locator('.atlas-world[aria-current]')).toHaveAccessibleName(/已收藏.*已到访/)
})

test('upgrading a full v1 album keeps the newest 48 postcards across reloads', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Create a v1 database on the same origin before the app first opens it.
  await page.goto('/bird.png')
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('codeorbit-base', 1)
        request.onupgradeneeded = () => {
          const album = request.result.createObjectStore('album', { keyPath: 'id' })
          for (let i = 0; i < 48; i++) {
            album.put({
              id: 'old-' + i,
              createdAt: i + 1,
              owner: 'whitsats',
              repoName: 'old-' + i,
              theme: 'forest',
              mood: 'day',
              dataUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',
            })
          }
        }
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          request.result.close()
          resolve()
        }
      }),
  )
  await page.goto('/?user=whitsats&repo=dsh-composer-pet')
  await page.locator('.ready .launch').click()
  await page.getByRole('button', { name: '星球明信片' }).click()
  await page.getByRole('button', { name: '拍一张明信片' }).click()
  await expect(page.locator('.toast')).toContainText('已收入基地相册')

  const openAlbum = async () => {
    await page.goto('/')
    await page.locator('.cabin-entry').click()
    await page.getByRole('tab', { name: /相册/ }).click()
  }
  await openAlbum()
  const cards = page.locator('.album-card')
  await expect(cards).toHaveCount(48)
  await expect(cards.first()).toContainText('dsh-composer-pet')
  await expect(cards.last()).toContainText('old-1')
  const image = cards.first().locator('img')
  await expect(image).toHaveAttribute('src', /^data:image\/png/)
  await expect(image).toHaveJSProperty('naturalWidth', 1600)
  await page.getByRole('button', { name: '删除相片 dsh-composer-pet' }).click()
  await expect(page.locator('.toast')).toContainText('已从相册移除')
  await openAlbum()
  await expect(cards).toHaveCount(47)
  await expect(cards.first()).toContainText('old-47')
})

test.describe('compact touch screen', () => {
  test.use({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })

  test('the chart controls fit and closing returns to the selected planet', async ({ page }) => {
    await page.goto('/?user=whitsats&repo=margin')
    await page.locator('.ready .launch').waitFor()
    await page.getByRole('button', { name: '星图', exact: true }).tap()
    const close = page.getByRole('button', { name: '关闭时间星图' })
    await expect(close).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.atlas-now')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: '放大星图' })).toBeInViewport({ ratio: 1 })
    await close.tap()
    await expect(focused(page)).toHaveText('margin')
  })
})

test.describe('mobile touch screen', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })

  test('tapping the rocket walks straight across the plaza without requiring a keyboard', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.locator('#cabinPin')).toBeVisible()
    await page.touchscreen.tap(321, 515)
    await expect(page.locator('.base-walk-hint')).toContainText('已走到登船桥')
    await page.locator('.cover-go').tap()
    await expect(page.locator('.arrive-hero')).toBeVisible()
  })

  test('a single project without language data remains explorable with storage blocked', async ({
    page,
  }) => {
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
    await page.getByRole('button', { name: '星球明信片' }).tap()
    await page.getByRole('button', { name: '拍一张明信片' }).tap()
    await expect(page.locator('.toast')).toContainText('刷新前请下载 PNG')
    await page.getByRole('button', { name: '重拍一张' }).tap()
    await page.getByRole('button', { name: '退出拍照' }).tap()
    await page.locator('.groundnav .gold').tap()
    await expect(page.locator('.room-host')).toContainText('星系主人')
    await page.locator('#room-timeline').tap()
    await expect(archive(page).getByRole('heading')).toHaveText('world-001')
    await expect(archive(page).locator('.archive-event')).toHaveCount(1)
    await expect(archive(page).getByRole('slider')).toBeDisabled()
    await archive(page).locator('.archive-top button').tap()
    await page.locator('.room-top button').tap()
    await page.locator('button.end').tap()
    await expect(page.locator('.goodbye')).toContainText('tiny-star')
    await page.locator('.goodbye .gold').tap()
    await expect(page.getByRole('heading', { name: '星码漫游' })).toBeVisible()
  })
})

test('Star from the archive updates the same planet without changing the local heart', async ({ page }) => {
  await signedInGalaxy(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let marked = false
  const methods: string[] = []
  let reads = 0
  await page.route('**/user/starred/rose/world-001', async (r) => {
    const method = r.request().method()
    methods.push(method)
    if (method === 'PUT') marked = true
    if (method === 'DELETE') marked = false
    return r.fulfill({ headers: cors, status: method === 'GET' && !marked ? 404 : 204 })
  })
  await page.route('**/repos/rose/world-001', (r) =>
    r.fulfill({
      headers: cors,
      json: { html_url: 'https://github.com/rose/world-001', stargazers_count: 17 },
    }),
  )
  await page.route('**/repos/rose/world-001/readme', (r) => {
    reads++
    return r.fulfill({
      headers: cors,
      json: {
        encoding: 'base64',
        path: 'docs/README.md',
        html_url: 'https://github.com/rose/world-001/blob/main/docs/README.md',
        content: Buffer.from(
          [
            '# 星球之书',
            '## 安装',
            '',
            '| A | B |',
            '| - | - |',
            '| 1 | 2 |',
            '',
            '[文档](guide.md)',
            '[另一颗星球](https://github.com/lily/world-002)',
            '[不安全](javascript:alert(1))',
            '',
            '<script>window.unsafe=true</script>',
          ].join('\n'),
        ).toString('base64'),
      },
    })
  })
  await page.goto('/?user=rose&repo=world-001')
  await page.locator('main.ready .launch').click()
  await page.getByRole('button', { name: '收藏', exact: true }).click()
  await expect(page.locator('.groundTop .repo-star')).toContainText('17')
  await page.getByRole('button', { name: '进入档案馆' }).click()
  expect(reads).toBe(0)
  await page.locator('#room-readme').click()
  const panel = archive(page)
  await expect(panel.locator('.book-body h1')).toHaveText('星球之书')
  await expect(panel.locator('td').last()).toHaveText('2')
  await expect(panel.getByRole('link', { name: '文档' })).toHaveAttribute(
    'href',
    'https://github.com/rose/world-001/blob/main/docs/guide.md',
  )
  await expect(panel.getByRole('link', { name: '不安全' })).toHaveCount(0)
  await expect(panel.locator('script')).toHaveCount(0)
  await panel.getByLabel('README 目录').selectOption({ label: '安装' })
  await panel.getByRole('button', { name: /^GitHub Star / }).click()
  await expect(panel.locator('.repo-star')).toContainText('18')
  await page.keyboard.press('Escape')
  await page.locator('.room-top button').click()
  await expect(page.locator('.groundTop .repo-star')).toContainText('已 Star')
  await page.getByRole('button', { name: /取消 GitHub Star/ }).click()
  await expect(page.locator('.groundTop .repo-star')).toContainText('17')
  await expect(page.getByRole('button', { name: '取消收藏', exact: true })).toBeVisible()
  expect(methods).toEqual(['GET', 'PUT', 'DELETE'])
  await page.getByRole('button', { name: '进入档案馆' }).click()
  await page.locator('#room-readme').click()
  await panel.getByRole('button', { name: '飞往 lily/world-002' }).click()
  await expect(focused(page)).toHaveText('world-002')
  expect(reads).toBe(1)
})

test('constellations, shared Stars and language filters travel only to eligible public projects', async ({
  page,
}) => {
  await signedInGalaxy(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const items = publicRepos('rose', 7).map((r, i) => ({
    ...r,
    owner: { login: 'rose' },
    visibility: 'public',
    private: false,
    stargazers_count: 36 + i,
    language: i > 3 ? 'TypeScript' : 'Python',
  }))
  const secret = { ...items[0], name: 'secret', html_url: 'https://github.com/rose/secret', private: true }
  let pages = 0
  await page.route('**/user/starred?*', (r) => {
    pages++
    return r.fulfill({
      headers: cors,
      json: r.request().url().endsWith('page=2')
        ? items.slice(4)
        : [...items.slice(0, 4), ...Array(96).fill(secret)],
    })
  })
  await page.route('**/users/lily/starred?*', (r) =>
    r.fulfill({
      headers: cors,
      json: [items[2], items[4], { ...items[1], name: 'extra', html_url: 'https://github.com/rose/extra' }],
    }),
  )
  await page.goto('/?user=lily&repo=world-001')
  await page.getByRole('button', { name: '星图', exact: true }).click()
  await page.getByRole('button', { name: '同好航线' }).click()
  await expect(page.locator('.route-list li')).toHaveCount(3)
  await page.locator('.star-tabs').getByText('我的星座').click()
  await expect(page.locator('.route-list li')).toHaveCount(4)
  await page.getByRole('button', { name: '加载更多 Star' }).click()
  await expect(page.locator('.route-list li')).toHaveCount(7)
  await expect(page.locator('.star-field > button')).toHaveCount(7)
  await expect(page.locator('.route-list')).not.toContainText('secret')
  await page.locator('.star-tabs').getByText('共同 Star').click()
  await expect(page.locator('.route-list li')).toHaveCount(2)
  await page.getByLabel('星座语言').selectOption('TypeScript')
  await expect(page.locator('.route-list li')).toHaveCount(1)
  await page.locator('.star-field > button').click()
  await expect(page.locator('.groundTop')).toContainText('world-005')
  await expect(page.locator('.groundTop')).toContainText('已 Star')
  await page.locator('.route-controls button').first().click()
  await expect(page.locator('.route-list [aria-current]')).toContainText('world-005')
  expect(pages).toBe(2)
})

test('read-only Token keeps browsing when a Star fails, with a single prefilled link under settings', async ({
  page,
}) => {
  await signedInGalaxy(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/user/starred/rose/world-001', (r) =>
    r.fulfill({
      headers: cors,
      status: r.request().method() === 'GET' ? 404 : 403,
      json: { message: 'Resource not accessible by personal access token' },
    }),
  )
  await page.goto('/?user=rose&repo=world-001')
  await page.locator('main.ready .launch').click()
  await page.getByRole('button', { name: /^GitHub Star / }).click()
  await expect(page.locator('.groundTop .repo-star a')).toHaveAttribute(
    'href',
    'https://github.com/rose/world-001',
  )
  await expect(page.locator('.toast')).toContainText('Starring')
  await page.getByRole('button', { name: '旅行设置' }).click()
  await page.getByRole('button', { name: /GitHub Token 授权/ }).click()
  await expect(page.locator('.token-profile')).toContainText('@traveler')
  await page.getByRole('button', { name: '更换 Token' }).click()
  await expect(page.locator('.token-panel a')).toHaveCount(1)
  await expect(page.locator('.token-panel a')).toHaveAttribute('href', /starring=write/)
})
