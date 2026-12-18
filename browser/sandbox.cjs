const { chromium, devices, expect } = require('playwright/test')
const { mkdirSync } = require('node:fs')

async function check(browser, touch) {
  const context = await browser.newContext(touch ? devices['Pixel 7'] : { viewport: { width: 1366, height: 768 } })
  const page = await context.newPage()
  const mode = touch ? 'touch' : 'mouse'
  const errors = []
  page.on('pageerror', error => errors.push(error))
  page.setDefaultTimeout(3500)
  const button = name => page.getByRole('button', { name, exact: true })
  const tap = target => touch ? target.tap() : target.click()
  const click = name => tap(button(name))
  const see = text => expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible()
  async function shot(name) {
    if (!process.env.SHOTS) return
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.screenshot({ scale: 'css', path: process.env.SHOTS + '/' + mode + '-sandbox-' + name + '.png' })
  }
  try {
    await page.goto(process.env.BASE_URL || 'http://127.0.0.1:8765/')
    await shot('home')
    await click('灶台 · 自由搭配')
    await see('自由沙盒')
    await click('米面豆')
    await click('大米')
    await see('365 kcal')
    await see('5.71 元／kg')
    await see('2026 年 10 月 19～25 日')
    await see('USDA')
    await shot('detail')
    await click('放入餐盘')
    await see('仅列贡献与缺口')
    await click('肉蛋奶')
    await click('鸡腿')
    await click('放入餐盘')
    await see('待验证')
    await see('总分')
    await see('口味与体验')
    await see('0.00～8.00')
    const rice = page.getByRole('spinbutton', { name: '大米克数' })
    await rice.fill('-1')
    await see('大米克数须大于 0')
    await rice.fill('100')
    await see('579 kcal')
    await see('总分 63.64～78.07')
    await see('3.85 元，主动 6 分钟，折算 10 分钟')
    await click('移除鸡腿')
    await click('鲤鱼')
    await click('放入餐盘')
    await page.getByRole('spinbutton', { name: '鲤鱼克数' }).fill('300')
    await click('看结果')
    await tap(page.getByText('原因与改良', { exact: true }).first())
    await see(/维生素 D 74.1 μg，超过 UL 50/)
    await page.getByText(/维生素 D 74.1 μg，超过 UL 50/).first().evaluate(el => el.scrollIntoView({ block: 'center' }))
    await shot('upper-limit')
    await click('移除鲤鱼')
    await click('鸡腿')
    await click('放入餐盘')
    for (const name of ['电饭煲', '微波炉', '空气炸锅', '燃气灶', '电压力锅', '冷藏冷冻冰箱', '电热水壶']) {
      await click(name)
      await see(name + ' · ')
      await see('折算')
      await see('元，主动')
    }
    await click('分盒复热')
    await see('复热前')
    await shot('devices')
    await click('移除鸡腿')
    await see('仅列贡献与缺口')
    await click('预设食谱')
    await shot('recipes')
    await click('鸡腿蔬菜焖饭')
    await see('原版')
    await see('食材依据')
    await rice.fill('75')
    await see('改版')
    await see('分差')
    await click('看结果')
    await shot('comparison')
    await tap(page.getByText('原因与改良', { exact: true }).first())
    await see('其余餐')
    await tap(page.getByText('原始数据与公式条款', { exact: true }).first())
    await see('原始费用')
    await click('撤销')
    await expect(rice).toHaveValue('90')
    await rice.fill('80')
    await page.reload()
    await click('灶台 · 自由搭配')
    await expect(rice).toHaveValue('80')
    await click('恢复原版')
    await expect(rice).toHaveValue('90')
    await click('预设食谱')
    await click('第七章 · 例一焖饭')
    await see('总分 72.26～92.26')
    await see('21.96～33.96 / 35')
    await click('看结果')
    await shot('lesson')
    await see('18.00 / 20')
    await tap(page.getByText('原因与改良', { exact: true }).first())
    await tap(page.getByText('原始数据与公式条款', { exact: true }).first())
    await see('等效日均 12 分钟，15 元')
    await see('时间 14.30')
    await click('微波复热')
    await see('改版')
    await click('空盘重搭')
    await click('米面豆')
    const source = button('大米')
    await source.scrollIntoViewIfNeeded()
    const start = await source.boundingBox()
    const end = await button('放入餐盘').boundingBox()
    if (touch) {
      const session = await page.context().newCDPSession(page)
      const move = (type, fraction) => session.send('Input.dispatchTouchEvent', {
        type, touchPoints: fraction == null ? [] : [{
          x: start.x + 25 + fraction * (end.x - start.x),
          y: start.y + 25 + fraction * (end.y - start.y)
        }]
      })
      await move('touchStart', 0)
      for (let step = 1; step <= 12; step++) await move('touchMove', step / 12)
      await move('touchEnd')
      await session.detach()
    } else {
      await page.mouse.move(start.x + 25, start.y + 25)
      await page.mouse.down()
      await page.mouse.move(end.x + 25, end.y + 25, { steps: 8 })
      await page.mouse.up()
    }
    await expect(rice).toHaveValue('90')
    const ingredients = {
      肉蛋奶: '猪后腿肉 猪五花 猪排骨 牛腿 羊腿 鸡腿 鸡胸 鸭肉 鲤鱼 虾 鸡蛋 巴氏奶 酸奶',
      米面豆: '大米 面粉 黄豆 绿豆 花生米 鲜毛豆 土豆',
      调味: '豆油 花生油 菜籽油 酱油 食盐 白糖 生姜 大蒜 大葱',
      瓜茄: '苦瓜 西葫芦 冬瓜 黄瓜 青尖椒 南瓜 番茄 豆角 茄子',
      时蔬: '油菜 圆白菜 西兰花 菠菜 菜花 胡萝卜 大白菜 白萝卜 黄豆芽 绿豆芽 芹菜 莲藕 生菜 洋葱',
      鲜果: '苹果 香蕉 梨 葡萄 西瓜 柑橘 菠萝 芒果'
    }
    for (const [group, names] of Object.entries(ingredients)) {
      await click(group)
      for (const name of names.split(' ')) {
        await click(name)
        await see(name + ' · 每 100 g')
        await see('历史零售估算')
        await see('SR Legacy')
        await expect(page.getByRole('main')).not.toContainText(/市商务|省|县|区政府|模拟数据|虚拟数据|https?:/)
        await click('放入餐盘')
        await expect(page.getByRole('spinbutton', { name: name + '克数' })).toBeVisible()
        await see('kcal ·')
        await click('撤销')
      }
    }
    console.log(mode, '60 种已入盘')
    const recipes = ['鸡腿蔬菜焖饭', '蒜蓉青菜鸡胸饭', '苹果酸奶薯泥配蛋', '牛奶绿豆粥配蛋', '姜香鲤鱼青菜饭',
      '番茄炒蛋盖饭', '青菜牛肉面', '虾仁毛豆蛋饭', '酱烧肉丁盖饭', '黄瓜肉末拌面', '五花卤蛋青菜饭',
      '土豆胡萝卜鸡饭', '白菜鲜肉水饺', '肉末茄子饭', '豆芽牛肉宽面', '烤鸭黄瓜饭', '荷包蛋菠菜汤面',
      '鸡肉青菜焖饭', '青椒牛肉丝饭', '白菜猪肉馄饨汤']
    for (const name of recipes) {
      await click('预设食谱')
      await click(name)
      await see('起始食谱 · ' + name)
      await see('待验证')
      await see('总分')
      const field = page.getByRole('spinbutton').first()
      const grams = await field.inputValue()
      await field.fill(String(Number(grams) + 10))
      await see('改版减原版')
      await click('恢复原版')
      await expect(field).toHaveValue(grams)
    }
    console.log(mode, '20 套已改版')
    if (errors.length) throw errors[0]
    console.log(mode, '沙盒通过')
  } catch (e) {
    await shot('failure')
    throw errors[0] || e
  } finally {
    await context.close()
  }
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const touch of [false, true]) await check(browser, touch)
  } finally {
    await browser.close()
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
