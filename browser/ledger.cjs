const { expect } = require('playwright/test')

module.exports = ({ page, click, see, touch }) => ({
  async start(prediction) {
    await click('跳过引导')
    await expect(page.getByRole('button', { name: '开始操作' })).toBeDisabled()
    await click(prediction)
    await click('开始操作')
    await click('重玩本关')
    await click(prediction)
    await click('开始操作')
  },
  async undo() {
    await click('撤销')
    await page.reload()
    await click('继续冒险')
  },
  async reveal(stars, text) {
    await click('揭晓结果')
    await see('这次获得 ' + stars + ' 星')
    await see(text)
    await see('原版 · ')
    await see('改版 · ')
    await see('时间分差')
  },
  async fill(name, value) {
    const input = page.getByRole('spinbutton', { name, exact: true })
    if (touch) await input.tap()
    else await input.click()
    await input.fill(value)
  }
})
