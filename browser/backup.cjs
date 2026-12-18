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
  const see = text => expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible()
  const field = name => page.getByLabel(name, { exact: true })
  const fill = (name, value) => field(name).fill(String(value))
  const choose = (name, label) => field(name).selectOption({ label })
  const answer = (name, text) => click(text, page.getByRole('group', { name, exact: true }))
  async function shot(name) {
    if (!process.env.SHOTS) return
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.screenshot({ path: process.env.SHOTS + '/' + mode + '-backup-' + name + '.png', scale: 'css' })
  }
  async function upload(buffer) {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('导入 JSON')])
    await picker.setFiles({ name: 'backup.json', mimeType: 'application/json', buffer })
  }
  async function restore(data) {
    await click('我的')
    await click('存档管理')
    await upload(data)
    await see('覆盖本机')
    await shot('confirm')
    await click('确认覆盖')
    await see('恢复成功')
    await click('回厨房')
    await see('继续冒险')
    await page.reload()
  }
  async function close() {
    await context.close()
    if (errors.length) throw errors[0]
  }
  return { page, click, press, see, shot, field, fill, choose, answer, upload, restore, close }
}

async function download({ page, click, shot }, name) {
  await click('我的')
  await click('存档管理')
  if (shot) await shot('overview')
  const [file] = await Promise.all([page.waitForEvent('download'), click('导出 JSON')])
  expect(file.suggestedFilename()).toMatch(/\.json$/)
  if (process.env.SHOTS) {
    mkdirSync(process.env.SHOTS, { recursive: true })
    await file.saveAs(process.env.SHOTS + '/' + name + '.json')
  }
  const data = readFileSync(await file.path())
  expect(JSON.parse(data)).toHaveProperty('personal')
  return data
}

exports.transferVictory = async (browser, source) => {
  const data = await download(source, source.touch ? 'touch-victory' : 'mouse-victory')
  const target = await kitchen(browser, !source.touch)
  await target.restore(data)
  await target.see('主线通关！')
  await target.click('继续冒险')
  await target.see('主线通关 · 40 关全部完成！')
  await target.shot('victory')
  await target.click('持续随机挑战')
  await target.see('返回主线')
  await target.close()
  console.log(source.touch ? '手机仿真 → 桌面' : '桌面 → 手机仿真', '通关存档通过')
}

async function progress({ page, click, press, field, answer, see }) {
  await click('视听设置')
  await press(field('音乐'))
  await press(field('减少动态效果'))
  await click('完成')
  await click('开始第一关')
  await click('制作便利')
  await click('开始操作')
  for (const [name, points] of [['营养健康', '35'], ['制作便利', '25'], ['经济成本', '20'], ['清洗便利', '12'], ['口味与体验', '8']]) {
    await answer(name, points)
  }
  await click('揭晓结果')
  await see('这次获得 1 星')
  await click('下一关')
  await click('先看餐次和完整性')
  await click('开始操作')
  await answer('送入午餐席', '鸡腿蔬菜焖饭')
  await click('我的')
  await press(page.getByText(/第 1 关 · 给午餐分配 100 分 · 待复练/))
  await click('复练第 1 关')
  await click('营养健康')
  await click('开始操作')
  await answer('营养健康', '35')
  await click('厨房')
  await click('展示柜')
  await click('厨房摆件')
  await click('预览橙色郁金香')
  await click('摆到厨房')
  await click('灶台 · 自由搭配')
  await click('预设食谱')
  await click('第七章 · 例一焖饭')
  await see('72.26～92.26')
  await click('厨房')
}

async function personal({ click, fill, choose, see }) {
  await click('餐桌')
  await click('新建单餐')
  await fill('食谱名称', '焖饭 <原版>')
  await fill('记录日期', '2026-10-07')
  await click('配方')
  await click('米面豆')
  await click('大米')
  await click('放入餐盘')
  await click('肉蛋奶')
  await click('鸡腿')
  await click('放入餐盘')
  await fill('大米克数', 100)
  await choose('用量依据', '实测 · 本人称重')
  await click('小票')
  for (const [food, source, weight, price] of [['大米', '实测 · 超市小票', 110, 6], ['鸡腿', '有据估算 · 同期零售报价', 200, 20]]) {
    await choose(food + '价格来源', source)
    await fill(food + '价格日期', '2026-10-06')
    await fill(food + '耗用毛重（g）', weight)
    await fill(food + '单价', price)
  }
  await choose('其他费用', '实测 · 已核账单')
  await fill('水电燃气（元）', 0.34)
  await click('制作')
  await choose('计时来源', '实测 · 本人计时')
  await click('添加时段')
  await fill('第 1 段分钟', 4)
  await click('试吃')
  await click('记录本人试吃')
  await fill('口味 1', 7)
  await click('看结果')
  await see('口味均值 7')
  await click('保存单餐')
  await click('周计划')
  await click('新建一周')
  await fill('方案名称', '七天 <原版>')
  await fill('起始日', '2026-10-07')
  await click('加入当天')
  await click('填入其余缺记日')
  await click('保存一周')
  await click('重开周方案 1')
  await see('4053 kcal')
  await click('厨房')
}

async function review({ page, click, field, press, see, shot }) {
  await expect(page.getByRole('img', { name: '橙色郁金香' })).toBeVisible()
  await click('视听设置')
  await expect(field('音乐')).not.toBeChecked()
  await expect(field('音效')).toBeChecked()
  await expect(field('减少动态效果')).toBeChecked()
  await shot('settings')
  await click('完成')
  await click('书本')
  await see('已解锁 2 / 11')
  await click('返回厨房')
  await click('展示柜')
  await see('徽章 1 / 20')
  await click('厨房')
  await click('继续冒险')
  await expect(page.getByRole('button', { name: '鸡腿蔬菜焖饭', pressed: true })).toBeVisible()
  await click('我的')
  await see('营养健康 · 达成 1 / 2')
  await press(page.getByText(/第 1 关 · 给午餐分配 100 分 · 待复练/))
  await see('上次错误 · 制作便利')
  await click('继续复练第 1 关')
  await expect(page.getByRole('button', { name: '35', pressed: true })).toBeVisible()
  await shot('practice')
  await click('厨房')
  await click('灶台 · 自由搭配')
  await see('72.26～92.26')
  await click('厨房')
  await click('餐桌')
  await click('重开第 1 版')
  await see('焖饭 <原版>')
  await see('能量 579 kcal')
  await see('成本 5.00 元，主动 4 分钟')
  await see('口味均值 7，最低 7')
  await see('长期接受未知')
  const total = () => page.getByRole('heading', { name: /^总分 / }).innerText()
  const meal = await total()
  await shot('meal')
  await see('18.00 / 20')
  await press(page.getByText('原因与改良', { exact: true }))
  await press(page.getByText('原始数据与公式条款', { exact: true }))
  await see('等效日均 12 分钟，15 元')
  await see('时间 14.30')
  await press(page.getByText('食谱、来源与核算口径'))
  await see('实测 · 本人称重')
  await see('实测 · 超市小票 · 2026-10-06')
  await see('有据估算 · 同期零售报价 · 2026-10-06')
  await see('清洗 · 未知')
  await click('回餐桌')
  await click('周计划')
  await click('重开周方案 1')
  await see('4053 kcal')
  const week = await total()
  await shot('week')
  await press(page.getByText('每日实吃版本与份量'))
  await see('2026-10-13 · 1 餐')
  await see('午餐 · 第 1 版')
  console.log(meal, week)
  return { meal, week }
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const desktop = await kitchen(browser, false)
    await progress(desktop)
    await personal(desktop)
    await desktop.page.reload()
    const totals = await review(desktop)
    const data = await download(desktop, 'mouse')
    await desktop.close()
    const phone = await kitchen(browser, true)
    await phone.click('开始第一关')
    await phone.click('营养健康')
    await phone.click('我的')
    await phone.click('存档管理')
    const changed = edit => {
      const archive = JSON.parse(data)
      edit(archive)
      return JSON.stringify(archive)
    }
    const invalid = [
      '{', changed(a => { a.game.stars = JSON.parse('{"__proto__":{}}') }),
      changed(a => { a.version = 2 }),
      changed(a => { a.game.current = 40 }),
      changed(a => { a.game.stars[1] = 4 }),
      changed(a => { a.game.decoration = 11 }),
      changed(a => { a.personal.games = {} }),
      changed(a => { a.settings.music = 'true' }),
      changed(a => { a.game.learning[1][0].label = '<img src=x>' }),
      changed(a => { a.game.games[1].history[0].prediction = '<img src=x>' }),
      changed(a => { a.game.sandbox.current.grams.other = 25 }),
      changed(a => { a.personal.weeks[0].days[0][0].version = 9 }),
      changed(a => { a.personal.meals[0].tastings[0].taste = '11' }),
      changed(a => { a.personal.meals[0].tastings[0].origin = 'game' })
    ]
    for (const json of invalid) {
      await phone.upload(Buffer.from(json))
      await phone.see('存档无效')
    }
    await phone.shot('invalid')
    await phone.upload(data)
    await phone.click('取消')
    await phone.click('返回')
    await phone.page.reload()
    await phone.click('继续冒险')
    await expect(phone.page.getByRole('button', { name: '营养健康', pressed: true })).toBeVisible()
    console.log(invalid.length, '份异常存档和取消覆盖均保留原进度')
    await phone.restore(data)
    expect(await review(phone)).toEqual(totals)
    await phone.click('编辑并保留原版')
    await phone.click('加入当天')
    await phone.click('保存一周')
    await phone.click('重开周方案 2')
    await phone.see('4632 kcal')
    await phone.click('回餐桌')
    await phone.click('重开第 1 版')
    await phone.click('编辑并保留原版')
    await phone.click('配方')
    await phone.click('分盒复热')
    await phone.click('看结果')
    await phone.see('复热版 · 观察 0 天')
    await phone.click('保存单餐')
    await phone.click('新建单餐')
    await phone.fill('食谱名称', '单餐草稿')
    await phone.click('回餐桌')
    await phone.click('周计划')
    await phone.click('新建一周')
    await phone.fill('方案名称', '周草稿')
    const updated = await download(phone, 'touch')
    await phone.close()
    const back = await kitchen(browser, false)
    await back.restore(updated)
    expect(await review(back)).toEqual(totals)
    await back.click('回周计划')
    await back.see('改自 W1')
    await back.click('继续周草稿')
    await expect(back.field('方案名称')).toHaveValue('周草稿')
    await back.click('回餐桌')
    await back.click('周计划')
    await back.click('重开周方案 2')
    await back.see('4632 kcal')
    await back.click('回餐桌')
    await back.see('对比第 1、2 版')
    await back.click('重开第 2 版')
    await back.see('0.00～8.00 / 8')
    await back.see('待验证')
    await back.click('回餐桌')
    await back.click('继续单餐草稿')
    await expect(back.field('食谱名称')).toHaveValue('单餐草稿')
    await back.close()
    console.log('桌面 → 手机仿真 → 新桌面存档通过')
  } finally {
    await browser.close()
  }
}
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1 })
