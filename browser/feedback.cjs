const { chromium, devices, expect } = require('playwright/test')
const { mkdirSync, writeFileSync } = require('node:fs')

async function listen(page, mode) {
  // Chrome 的自动选择参数需要 ASCII 标题，仅在独立采集时标识来源页。
  await page.evaluate(() => { document.title = 'kk-feedback' })
  const observer = await page.context().newPage()
  await observer.route('**/observer', route => route.fulfill({ contentType: 'text/html', body: '<title>observer</title><button>record</button>' }))
  await observer.goto(new URL('observer', page.url()).href)
  await observer.evaluate(() => {
    document.querySelector('button').onclick = () => window.ready = (async () => {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: true })
      if (stream.getVideoTracks()[0].getSettings().displaySurface !== 'browser' || stream.getAudioTracks().length !== 1) {
        throw Error('未取得独立标签页音轨')
      }
      const recorder = new MediaRecorder(new MediaStream(stream.getAudioTracks()))
      const chunks = []
      recorder.ondataavailable = e => chunks.push(e.data)
      window.stopClip = () => new Promise(resolve => {
        recorder.onstop = async () => {
          const bytes = await new Blob(chunks.splice(0)).arrayBuffer()
          const audio = new AudioContext()
          const clip = await audio.decodeAudioData(bytes.slice(0))
          const samples = clip.getChannelData(0)
          const peak = start => samples.slice(start * clip.sampleRate).reduce((v, n) => Math.max(v, Math.abs(n)), 0)
          resolve({ peak: peak(0), tail: peak(0.55), bytes: Array.from(new Uint8Array(bytes)) })
          await audio.close()
        }
        recorder.stop()
      })
      window.startClip = () => recorder.start()
    })()
  })
  await observer.getByRole('button').click()
  await observer.evaluate(() => Promise.race([window.ready,
    new Promise((_, reject) => setTimeout(() => reject(Error('未能采集音频')), 5000))]))
  await page.bringToFront()
  return async (name, play) => {
    await observer.evaluate(() => window.startClip())
    await play()
    const clip = await observer.evaluate(() => window.stopClip())
    if (process.env.SHOTS) writeFileSync(process.env.SHOTS + '/' + mode + '-' + name + '.webm', Buffer.from(clip.bytes))
    console.log(mode, name, clip.peak.toFixed(4), clip.tail.toFixed(4))
    return clip
  }
}

async function check(browser, touch) {
  const context = await browser.newContext(touch ? devices['Pixel 7'] : { viewport: { width: 1366, height: 768 } })
  const page = await context.newPage()
  const mode = touch ? 'touch' : 'mouse'
  const errors = []
  page.on('pageerror', error => errors.push(error))
  page.setDefaultTimeout(3000)
  const button = name => page.getByRole('button', { name, exact: true })
  async function shot(name) {
    if (!process.env.SHOTS) return
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.screenshot({ path: process.env.SHOTS + '/' + mode + '-' + name + '.png', scale: 'css' })
  }
  await page.goto(process.env.BASE_URL || 'http://127.0.0.1:8765/')
  const size = page.viewportSize()
  if (touch) {
    for (const [width, height] of [[320, 568], [568, 320]]) {
      await page.setViewportSize({ width, height })
      await expect(button('开始第一关')).toBeVisible()
      await shot('kitchen-' + width)
      const start = await button('开始第一关').boundingBox()
      const nav = await page.getByRole('navigation').boundingBox()
      expect(start.y + start.height).toBeLessThan(nav.y)
    }
    await page.setViewportSize(size)
  }
  await expect(button('开始第一关')).toBeVisible()
  await shot('home')
  const click = name => touch ? button(name).tap() : button(name).click()
  const listenFor = await listen(page, mode)
  async function round(quiet) {
    const name = quiet ? 'quiet' : 'review'
    const expectText = text => expect(page.getByText(text).first()).toBeVisible()
    await click(quiet ? '继续冒险' : '开始第一关')
    if (quiet) await click('重玩本关')
    await expect(cat('思考')).toBeVisible()
    await shot(name + '-question')
    await click('跳过引导')
    await expect(cat('思考')).toHaveCount(0)
    await click('制作便利')
    await click('开始操作')
    const clip = await listenFor(name + '-explanation', async () => {
      await click('揭晓结果')
      await expect(cat('困惑')).toBeVisible()
      await expectText('这次获得 0 星')
      await shot(name + '-wrong')
      await expect(cat('讲解')).toBeVisible({ timeout: 3000 })
      await expectText('便利和清洗分别计分')
      await shot(name + '-explain')
      await page.waitForTimeout(700)
    })
    expect(clip.peak > 0.002).toBe(!quiet)
    await click('改一处')
    for (const [name, value] of Object.entries({
      营养健康: '35', 制作便利: '25', 经济成本: '20', 清洗便利: '12', 口味与体验: '8', '哪项权重最高？': '营养健康'
    })) {
      const choice = page.getByRole('group', { name, exact: true }).getByRole('button', { name: value, exact: true })
      if (touch) await choice.tap()
      else await choice.click()
    }
    const breakdown = page.getByText('展开便利分明细')
    if (touch) await breakdown.tap()
    else await breakdown.click()
    await click('10')
    const win = await listenFor(name + '-success', async () => {
      await click('揭晓结果')
      await expect(cat('庆祝')).toBeVisible()
      await expectText('这次获得 3 星')
      await expectText('总分 86.50')
      await shot(name + '-success')
      await page.waitForTimeout(1200)
      await shot(name + '-stars')
    })
    expect(win.peak > 0.002).toBe(!quiet)
    await click('厨房')
  }
  const cat = pose => page.getByRole('img', { name: '星星' + pose })
  async function cook(quiet) {
    await click('灶台 · 自由搭配')
    const name = quiet ? 'quiet-' : ''
    const clip = await listenFor(name + 'serve', async () => {
      await click('米面豆')
      await click('大米')
      await click('放入餐盘')
      await expect(cat('举爪')).toBeVisible()
      await expect(page.getByRole('spinbutton', { name: '大米克数' })).toBeVisible()
      await shot(name + 'plate')
      await page.waitForTimeout(700)
    })
    expect(clip.peak > 0.002).toBe(!quiet)
    for (const [device, effect, label] of [['电饭煲', '蒸汽', 'steam'], ['燃气灶', '火焰', 'flame'], ['电热水壶', '气泡', 'bubble']]) {
      await click(device)
      const symbol = page.getByRole('img', { name: effect, exact: true })
      await expect(symbol).toBeVisible()
      await symbol.evaluate(el => el.scrollIntoView({ block: 'center' }))
      await shot(name + 'cook-' + label)
    }
    await click('厨房')
  }
  await cook(false)
  await round(false)
  await listenFor('idle', async () => {
    await click('厨房')
    await expect(cat('坐着')).toBeVisible()
    await expect(cat('趴睡')).toBeVisible({ timeout: 12500 })
    await shot('nap')
  })
  const controls = ['音乐', '音效', '减少动态效果']
  const setting = i => page.getByRole('checkbox', { name: controls[i], exact: true })
  for (const mask of [3, 1, 0, 2, 6, 4, 5, 7]) {
    await click('视听设置')
    if (mask === 3) await shot('preferences')
    for (const [i] of controls.entries()) {
      if (await setting(i).isChecked() !== !!(mask & 1 << i)) {
        if (touch) await setting(i).tap()
        else await setting(i).click()
      }
    }
    await click('完成')
    await page.reload()
    await click('视听设置')
    for (const [i] of controls.entries()) {
      await expect(setting(i)).toBeChecked({ checked: !!(mask & 1 << i) })
    }
    await page.waitForTimeout(500)
    const clip = await listenFor('settings-' + mask, async () => {
      await click('完成')
      await page.waitForTimeout(1300)
    })
    expect(clip.peak > 0.002).toBe(!!(mask & 3))
    expect(clip.tail > 0.002).toBe(!!(mask & 1))
    if (mask === 4) {
      await cook(true)
      await round(true)
    }
  }
  expect(errors).toEqual([])
  await context.close()
  console.log(mode, '视听检查通过')
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', ignoreDefaultArgs: ['--mute-audio'],
    args: ['--auto-select-tab-capture-source-by-title=kk-feedback'] })
  try {
    console.log(browser.version())
    for (const touch of [false, true]) await check(browser, touch)
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
