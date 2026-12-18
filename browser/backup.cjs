const { chromium, devices, expect } = require('playwright/test')
const { mkdirSync, readFileSync } = require('node:fs')

async function kitchen(browser, touch) {
  const context = await browser.newContext(touch ? devices['Pixel 7'] : { viewport: { width: 1366, height: 768 } })
  const page = await context.newPage()
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', error => errors.push(error))
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:8765/')
  const press = control => touch ? control.tap() : control.click()
  const click = (name, root = page) => press(root.getByRole('button', { name, exact: true }))
  const mode = touch ? 'touch' : 'mouse'
  const see = text => expect(page.getByText(text).first()).toBeVisible()
  async function shot(name) {
    if (!process.env.SHOTS) return
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.screenshot({ path: process.env.SHOTS + '/' + mode + '-backup-' + name + '.png', scale: 'css' })
  }
  async function download() {
    await click('我的')
    await click('存档管理')
    await shot('overview')
    const ready = page.waitForEvent('download')
    await click('导出 JSON')
    const file = await ready
    expect(file.suggestedFilename()).toMatch(/\.json$/)
    if (process.env.SHOTS) await file.saveAs(process.env.SHOTS + '/' + mode + '.json')
    const data = readFileSync(await file.path())
    expect(JSON.parse(data)).toHaveProperty('personal')
    return data
  }
  async function close() {
    await context.close()
    if (errors.length) throw errors[0]
  }
  return { page, click, press, see, shot, download, close }
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const desktop = await kitchen(browser, false)
    await desktop.download()
    await desktop.close()
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
