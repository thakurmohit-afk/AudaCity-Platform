// Isolated browser profile, no native capture, no live credentials.
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
  args: ['--disable-gpu', '--disable-background-networking', '--mute-audio'],
})
async function scenario(demo) {
  const proc = spawn(
    'python',
    [
      '-B',
      '-E',
      '-S',
      '-u',
      '-c',
      'from control import run,Coordinator;run(Coordinator(":memory:",' + (demo ? 'True' : 'False') + '))',
    ],
    { cwd: resolve('../..'), windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] },
  )
  const page = await browser.newPage({ viewport: { width: 1366, height: 880 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const dialog = page.getByRole('dialog')
  const button = (name) => dialog.getByRole('button', { name, exact: true }).click()
  const field = (name) => page.locator('[name="' + name + '"]')
  const panel = async (name) => {
    await click(name)
    await dialog.waitFor()
  }
  try {
    const url = String((await once(proc.stdout, 'data'))[0]).trim()
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort(),
    )
    await page.goto(url)
    if (demo) {
      await page.getByText('Midnight Arcade').waitFor()
      await click('Settings')
      await panel('Pair Android')
      await button('Generate code')
      const code = await dialog.locator('.time').innerText()
      const companion = await browser.newPage({ viewport: { width: 390, height: 844 } })
      const login = await companion.request.post(new URL('/api/v1/login', url).href, { data: { code } })
      assert.equal(login.status(), 200)
      await companion.goto(new URL('/#' + (await login.json()).token, url).href)
      await companion.getByText('Midnight Arcade').waitFor({ timeout: 5000 })
      await companion.getByText('Pause admissions').click()
      await companion.getByText('Open admissions').click()
      await companion.close()
      await button('Close')
      await click('Overview')
      await page.waitForTimeout(3800)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(1200)
      await page.screenshot({ path: 'dist/overview.png', fullPage: true })
      await panel('Why?')
      await dialog.getByText('Game not installed').waitFor()
      await button('Close')
      await page.keyboard.press('Control+k')
      await page.getByLabel('Find anything').fill('Resource')
      await page.keyboard.press('Enter')
      await dialog.getByText('Estimated additional seats').waitFor()
      await button('Close')
      await panel('Fleet view')
      await dialog.getByText('Midnight Arcade').waitFor()
      await button('Close')
      await click('Director Mode')
      await page.locator('.opening').waitFor()
      await click('Play reel')
      await page.waitForTimeout(300)
      await click('Pause reel')
      await page.getByLabel('Speed').selectOption('1.5')
      const output = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
      output.setDefaultTimeout(6000)
      output.on('pageerror', (e) => errors.push(e.message))
      for (const [urlPath, width, height] of [
        ['stage', 1920, 1080],
        ['portrait', 1080, 1920],
      ]) {
        await output.setViewportSize({ width, height })
        await output.goto(new URL('/' + urlPath, url).href)
        await output.locator('.shot').waitFor()
        assert.equal(await output.locator('button').count(), 0)
        assert.deepEqual(await output.locator('.stage').boundingBox(), { x: 0, y: 0, width, height })
        for (const [index, at] of [0, 3, 6, 9, 12, 15, 17, 18, 22].entries()) {
          await page.getByLabel('Scene').selectOption(String(at))
          await output.locator('.cut' + at).waitFor()
          await page.locator('.scrub').fill(String(at + (at === 17 ? 0.9 : 1.4)))
          await output.waitForTimeout(350)
          if ([9, 18, 22].includes(at)) await output.screenshot({ path: 'dist/' + urlPath + at + '.png' })
          assert(
            await output.locator('.shot h1').evaluate((h) => h.scrollWidth <= h.clientWidth + 1),
            'heading overflows ' + urlPath + ' ' + index,
          )
        }
      }
      await output.close()
      await click('Reset reel')
      await click('Close Director')
      await click('Players')
      await panel('New group')
      await field('name').fill('Night crew')
      await field('players').first().check()
      await field('players').nth(1).check()
      await field('games').first().check()
      await button('Save group')
      await page.getByText('Night crew').waitFor()
      await click('Schedule')
      await panel('Game night')
      await field('group').selectOption({ label: 'Night crew' })
      await field('game').selectOption({ label: 'Coastline' })
      await button('Reserve group')
      await page.getByText('Cancel event').first().click()
      await button('Confirm')
      await dialog.waitFor({ state: 'hidden' })
      await click('Players')
      await panel('Guest pass')
      await field('games').nth(2).check()
      await button('Create pass')
      const guestCode = await dialog.locator('code').innerText()
      const guest = await browser.newPage({ viewport: { width: 390, height: 844 } })
      guest.setDefaultTimeout(6000)
      await guest.goto(new URL('/play', url).href)
      await guest.getByText('Use a guest pass').click()
      await guest.locator('[name=pass]').fill(guestCode)
      await guest.locator('[name=name]').fill('June')
      await guest.locator('[name=password]').fill('disposable-guest')
      await guest.getByText('Redeem pass').click()
      await guest.getByText('Simulate play').click()
      await guest.getByText('Waiting for a PC').waitFor()
      await guest.getByText('Leave queue').click()
      await guest.getByText('Simulate play').waitFor()
      await guest.close()
      await button('Close')
      await click('Overview')
      await page.waitForTimeout(3700)
      await page.getByText('All hosts').click()
      await page.locator('.card').first().click()
      await button('Open session')
      await page.waitForTimeout(600)
      await page.screenshot({ path: 'dist/session.png' })
      await button('+15 min')
      await dialog.getByText('Simulate link loss').click()
      await dialog.getByText(/^Reconnect ·/).click()
      await button('End session')
      await button('Confirm')
      await dialog.waitFor({ state: 'hidden' })
      await click('Saves')
      await page.getByText('Confirmed').waitFor()
      await page.setViewportSize({ width: 390, height: 844 })
      await click('Overview')
      await page.waitForTimeout(500)
      await page.screenshot({ path: 'dist/mobile.png' })
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      await click('More')
      await button('Schedule')
      await page.getByText('Upcoming bookings').waitFor()
    } else {
      await page.getByText('Create a service').waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(650)
      await page.screenshot({ path: 'dist/setup.png' })
      await click('Create a service')
      await field('name').fill('Test Arcade')
      await click('Continue')
      await field('owner').fill('Test owner')
      await field('password').fill('test-only-password')
      await click('Continue')
      await click('Continue')
      await click('Open dashboard')
      await page.getByText('Test Arcade').waitFor()
      await panel('Add your first host')
      await field('name').fill('Studio')
      await field('gpu').fill('Simulated GPU')
      await button('Add host')
      await click('Players')
      await panel('Add player')
      await field('name').fill('Alex')
      await field('password').fill('test-only-password')
      await button('Add player')
      await click('Library')
      await panel('Add game')
      await field('name').fill('Test title')
      await field('hosts').check()
      await field('players').check()
      await button('Add game')
      await click('Overview')
      await panel('New session')
      await field('player').selectOption({ label: 'Alex' })
      await field('game').selectOption({ label: 'Test title' })
      await button('Simulate play')
      await page.getByText('Playing', { exact: true }).waitFor()
      const client = await browser.newPage()
      client.setDefaultTimeout(6000)
      await client.goto(new URL('/play', url).href)
      await client.locator('[name=name]').fill('Alex')
      await client.locator('[name=password]').fill('test-only-password')
      await client.getByText('Sign in').click()
      await client.getByText('End session').click()
      await client.getByText('Simulate play', { exact: false }).waitFor()
      await client.getByRole('button', { name: 'Favorite', exact: true }).click()
      await client.locator('[aria-pressed=true]').waitFor()
      await client.waitForTimeout(550)
      await client.screenshot({ path: 'dist/player.png' })
      await client.getByText('Simulate play', { exact: false }).click()
      await client.getByText('End session').waitFor()
      await client.close()
      await click('Settings')
      await panel('Lock workspace')
      await button('Confirm')
      await field('name').fill('Test owner')
      await field('password').fill('test-only-password')
      await click('Sign in')
      await page.getByText('Service settings').waitFor()
    }
    assert.deepEqual(errors, [])
    console.log(demo ? 'Showcase passed' : 'Setup passed')
  } catch (e) {
    // Page content and Playwright errors can include ephemeral credentials.
    const source = e.stack?.split('\n').find((line) => line.includes('smoke.mjs:'))
    throw new Error((demo ? 'Showcase' : 'Setup') + ' failed ' + (source?.match(/smoke\.mjs:\d+:\d+/)?.[0] || ''))
  } finally {
    proc.kill()
    await page.close()
  }
}
try {
  await scenario(true)
  await scenario(false)
} finally {
  await browser.close()
}
