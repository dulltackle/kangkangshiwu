const { chromium, devices, expect } = require('playwright/test')
const { mkdirSync, readdirSync } = require('node:fs')

async function play(browser, touch, chapters) {
  const context = await browser.newContext(touch ? devices['Pixel 7'] : { viewport: { width: 1366, height: 768 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error))
  page.setDefaultTimeout(4000)
  const mode = touch ? 'touch' : 'mouse'
  function click(name, root = page) {
    const button = root.getByRole('button', { name, exact: true })
    return touch ? button.tap() : button.click()
  }
  const see = text => expect(page.getByText(text).first()).toBeVisible()
  const choose = (name, text) => click(text, page.getByRole('group', { name, exact: true }))
  async function shot(name) {
    if (!process.env.SHOTS) return
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `${process.env.SHOTS}/${mode}-${name}.png`, fullPage: false })
  }
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:8765/')
  try {
    for (const [index, file] of chapters.entries()) {
      if (index) await click('下一关')
      await require('./' + file)({ page, click, see, choose, shot, touch })
      if (file === '07.cjs' || file === '10.cjs') {
        await require('./events.cjs')({ page, click, see, shot, touch }, file === '10.cjs')
      }
      await require('./cabinet.cjs')({ page, click, see, shot }, parseInt(file), index + 1)
      if (file === '10.cjs') await require('./backup.cjs').transferVictory(browser, { page, click, touch })
      if (errors.length) throw errors[0]
      console.log(mode, file, '通过')
    }
  } catch (error) {
    await shot('failure')
    throw errors[0] || error
  } finally {
    await context.close()
  }
}

async function run() {
  const chapters = readdirSync(__dirname).filter(file => /^\d\d\.cjs$/.test(file) &&
    (!process.argv[2] || parseInt(file) <= Number(process.argv[2]))).sort()
  const browser = await chromium.launch({ channel: 'chrome' })
  console.log('Chrome', browser.version())
  try {
    for (const touch of [false, true]) await play(browser, touch, chapters)
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
