const { expect } = require('playwright/test')

module.exports = async ({ page, click, see, shot, touch }, finished) => {
  const entry = finished ? '持续随机挑战' : '进阶事件练习'
  if (!finished) await expect(page.getByRole('button', { name: '持续随机挑战' })).toHaveCount(0)
  if (finished) {
    await see('持续随机挑战')
    await click('厨房')
    await click('任务板')
  }
  await click(entry)
  await see('原版 · 鸡腿蔬菜焖饭')
  const select = page.getByRole('combobox', { name: '事件卡' })
  await select.selectOption({ label: '食材涨价' })
  await click('超出限制')
  await click('只调整食材费')
  await click('揭晓结果')
  await see('再想一想')
  await see('你选了超出限制')
  await page.reload()
  await click('任务板')
  await click(entry)
  await see('再想一想')
  await click('改一处')
  await click('撤销')
  await expect(page.getByRole('button', { name: '只调整食材费' })).toHaveAttribute('aria-pressed', 'false')
  await click('可以照做')
  await click('只调整食材费')
  await click('揭晓结果')
  await see('应对成功')
  await see('费用 5.00 → 5.90 元')
  const { scoreMeal } = await import('../engine/meal.mjs')
  const { lunch } = await import('../ui/lunch.mjs')
  const original = lunch()
  original.days[0].meals[0].burden.time.push({ kind: 'auto', minutes: 20 })
  await see('总分 ' + scoreMeal(original, 'price').displayTotal)
  await shot('event-price')
  await select.selectOption({ label: '冷冻空间不足' })
  await click('可以照做')
  await click('赶紧复热省时')
  await click('揭晓结果')
  await see('再想一想')
  await see('食品安全未通过，即使省时也要淘汰')
  await click('改一处')
  await click('淘汰方案')
  await click('弃用失温餐')
  await click('揭晓结果')
  await see('应对成功')
  await see('淘汰 · 无正式等级')
  await see('采购储存 3 → 2 分')
  await shot('event-cold')
  await click('随机新局')
  await expect(select).not.toHaveValue('冷冻空间不足')
  await expect(page.getByRole('button', { name: '揭晓结果' })).toBeDisabled()
  const drawn = await select.inputValue()
  await page.reload()
  await click('任务板')
  await click(entry)
  await expect(select).toHaveValue(drawn)
  await shot(finished ? 'event-continuous' : 'event-random')
  const cases = [
    ['临时加班', '超出限制', '保留原计时', '主动上限 5 → 3 分钟'],
    ['常用菜缺货', '可以照做', '扣采购便利分', '采购储存 3 → 2 分'],
    ['配送加费', '超出限制', '另计配送费', '费用 5.00 → 7.00 元'],
    ['采购绕路', '超出限制', '计入额外路程', '主动 4 → 6 分钟'],
    ['设备停用', '超出限制', '按看守折算', '折算 6 → 20 分钟'],
    ['改用耗材', '可以照做', '计费也计时', '费用 5.00 → 5.50 元', '主动 4 → 5 分钟'],
    ['食材报废', '超出限制', '另计未入账损耗', '费用 5.00 → 6.50 元'],
    ['实吃份数减少', '超出限制', '仅一份分摊', '费用 5.00 → 10.00 元', '清洗 3 → 6 件', '折算 6 → 12 分钟'],
    ['临时加餐', '可以照做', '回填三项', '能量 650 → 700 kcal', '费用 5.00 → 6.00 元', '主动 4 → 5 分钟'],
    ['复热方式变化', '先补证据', '新版重新试吃', '待验证 · 无正式等级', '总分 79.70～87.70'],
    ['漏记清洗', '超出限制', '分别计件和计时', '清洗 3 → 4 件', '主动 4 → 5 分钟'],
    ['烹饪失败重做', '超出限制', '计入整次返工', '费用 5.00 → 10.00 元', '主动 4 → 8 分钟', '清洗 3 → 6 件'],
    ['标签缺项', '先补证据', '保留得分区间', '门槛通过 · 无正式等级', '总分 84.90～85.90']
  ]
  for (const [index, [name, action, basis, ...effects]] of cases.entries()) {
    await select.selectOption({ label: name })
    await click(action === '可以照做' ? '超出限制' : '可以照做')
    await click(basis)
    await click('揭晓结果')
    await see('再想一想')
    await click('改一处')
    await click(action)
    await click('揭晓结果')
    await see('应对成功')
    for (const effect of effects) await see(effect)
    await see('总分 85.90')
    console.log(touch ? 'touch' : 'mouse', name, ...effects)
    await shot('event-' + index)
  }
  await click('随机新局')
  await expect(select).not.toHaveValue('标签缺项')
  await click('返回主线')
  await see('这次获得 3 星')
  await see(finished ? '第 40 关' : '第 28 关')
  await click('我的')
  await see(finished ? '120 /' : '84 /')
  await click('厨房')
  await click('继续冒险')
  await see('这次获得 3 星')
}
