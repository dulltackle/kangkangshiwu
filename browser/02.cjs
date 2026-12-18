const { expect } = require('playwright/test')

module.exports = async ({ page, click, see, choose, shot, touch }) => {
  async function start(prediction) {
    await click('跳过引导')
    await see('先预测')
    await expect(page.getByRole('button', { name: '开始操作' })).toBeDisabled()
    await click(prediction)
    await click('开始操作')
  }

  async function checkLevel(name, prediction, decisions, bonuses) {
    const [group, wrong, right] = decisions[0]
    await choose(group, wrong)
    await shot(name)
    for (const [label, choice] of [...decisions.slice(1), ...bonuses]) await choose(label, choice)
    await click('揭晓结果')
    await see('这次获得 0 星')
    for (const [, , , hint] of [...decisions, ...bonuses]) await see(hint)
    await shot(name + '-retry')
    await click('重玩本关')
    await start(prediction)
    await choose(group, right)
    await choose(group, wrong)
    await click('撤销')
    await page.reload()
    await click('继续冒险')
    await expect(page.getByRole('group', { name: group }).getByRole('button', { name: right, pressed: true })).toBeVisible()
    for (const [label, , answer] of decisions.slice(1)) await choose(label, answer)
    await click('揭晓结果')
    await see('这次获得 1 星')
    for (const [i, [label, , answer]] of bonuses.entries()) {
      await click('改一处')
      await choose(label, answer)
      await click('揭晓结果')
      await see(`这次获得 ${i + 2} 星`)
    }
  }

  await start('高分可以抵消')
  await see('已确认生熟交叉污染')
  await see('冷藏过程不明')
  await see('安全核查通过')
  await checkLevel('safety', '先查安全', [
    ['甲盒', '通过安全项', '淘汰', '高分抵消不了污染'],
    ['乙盒', '淘汰', '待验证', '看不到冷藏记录'],
    ['丙盒', '待验证', '通过安全项', '丙的安全记录齐全']
  ], [
    ['乙还要查什么？', '口味分', '冷藏温度记录', '补查冷藏时段的温度'],
    ['乙能现在试吃吗？', '先尝一口', '暂缓试吃', '不能靠尝味道判断']
  ])
  await see('总分 90.10')
  await see('淘汰 · 无正式等级 · 不入排名')
  await see('待验证 · 无正式等级 · 不入排名')
  await see('门槛通过 · B 级')

  await click('下一关')
  await start('一次偏低就淘汰')
  const evidence = page.getByText('展开乙的逐日记录')
  if (touch) await evidence.tap()
  else await evidence.click()
  await see('660、800、800、800、800、800、800 mg')
  await shot('calcium')
  await checkLevel('rotation', '先看复核结论', [
    ['甲案', '需改良', '淘汰', '长期重复会超过适用上限'],
    ['乙案', '淘汰', '需改良', '只有一天偏低'],
    ['丙案', '通过口味项', '淘汰', '9 分不能抵消'],
    ['丁案', '淘汰', '通过口味项', '恰好 6 分']
  ], [
    ['口味门槛是哪条？', '高于 6 分', '至少 6 分', '小于 6 分才淘汰'],
    ['怎样补乙的缺口？', '多加酱油', '调整奶量再核钙', '复核日均钙摄入']
  ])
  await see('门槛通过 · A 级 · 需改良')
  await see('日均钙 780 mg')
  await see('复热版实测口味 5 分')
  await see('复热版实测口味 6 分')

  await click('下一关')
  await start('两份都先挂起')
  await see('两份都未试吃')
  const hazard = page.getByText('查看甲的安全记录')
  if (touch) await hazard.tap()
  else await hazard.click()
  await see('鸡肉中心已确认未熟')
  await shot('hazard')
  await checkLevel('untried', '先看已知风险', [
    ['甲的资格', '待验证', '淘汰', '已知否决优先'],
    ['乙的资格', '淘汰', '待验证', '没有试吃记录不等于口味差']
  ], [
    ['谁能上正式榜？', '只有乙', '都移出', '两份都没有正式等级'],
    ['给谁安排试吃？', '两份都试', '只给乙', '甲未熟，不能试吃']
  ])
  await see('淘汰 · 无正式等级 · 不入排名')
  await see('待验证 · 无正式等级 · 不入排名')
  await see('总分 80.30～88.30')

  await click('下一关')
  await start('先排最高分')
  await see('93.30')
  await see('复热条件不明')
  await see('营养偏差可修正')
  await choose('只保留一份周计划', '乙 · 豆腐饭')
  await click('揭晓结果')
  await see('这次获得 0 星')
  await see('补齐复热记录再核查')
  await click('改一处')
  await checkLevel('ranking', '先按资格筛', [
    ['只保留一份周计划', '甲 · 鱼饭', '丙 · 周轮换', '储存失温已经确认']
  ], [
    ['甲、乙分别贴什么标签？', '甲乙都淘汰', '甲淘汰，乙待验证', '未知和已知危险要分开'],
    ['需改良能否参与比较？', '一定不能', '门槛通过且分数确定就能', '先补足再长期采用']
  ])
  const { scoreWeek } = await import('../engine/week.mjs')
  const { rotation } = await import('../examples/week.mjs')
  const result = scoreWeek(rotation)
  await see('门槛通过 · ' + result.grade + ' 级 · 需改良')
  await see('总分 ' + result.displayTotal)
  await see('淘汰 · 无正式等级 · 不入排名')
  await see('待验证 · 无正式等级 · 不入排名')
  await page.getByText('总分 90.15').scrollIntoViewIfNeeded()
  await shot('ranking-result')
}
