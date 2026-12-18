const { expect } = require('playwright/test')

const chapters = [
  ['午餐小当家', '草莓蛋糕'], ['安全守门员', '黄铜烛灯'], ['时间魔法师', '泰迪熊'],
  ['精算掌柜', '罗勒盆栽'], ['洗碗能手', '星星夜灯'], ['试吃达人', '天鹅八音盒'],
  ['营养研究员', '蓝花茶壶'], ['证据侦探', '红顶小屋'], ['一周规划师', '木轮小鸭'], ['食屋大厨', '白兔水晶球']
]
const milestones = [
  ['初来食屋', '第一颗笑星', '戴上厨师帽'], ['翻开食谱'], ['左右开弓'], ['小锅开火'],
  ['满载而归'], ['分秒必争'], ['星星的搭档'], [], [], ['满星桂冠']
]

module.exports = async ({ page, click, see, shot }, chapter, completed) => {
  const [badge, decor] = chapters[chapter - 1]
  await click('厨房')
  await click('展示柜')
  const earned = milestones.slice(0, completed).flat()
  await see(`徽章 ${completed + earned.length} / 20`)
  for (const name of [badge, ...earned]) {
    await expect(page.getByRole('group', { name, exact: true })).toContainText('已获得')
  }
  await shot('medals-' + chapter)
  await click('厨房摆件')
  await see(`摆件 ${completed + 2} / 12`)
  await shot('decor-' + chapter)
  await click('预览' + decor)
  await click('摆到厨房')
  await page.reload()
  await expect(page.getByRole('img', { name: decor })).toBeVisible()
  await shot('kitchen-' + chapter)
  await click('继续冒险')
  await see('这次获得 3 星')
}
