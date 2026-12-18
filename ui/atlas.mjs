import { state } from './store.mjs'
import { devices, foods, recipes, foodDetail, methods } from './recipes.mjs'
import { meal } from './view.mjs'
import { ingredient, equipment } from './pantry.mjs'
import { nutrientCurves } from './curves.mjs'

const rules = [
  [0, '一餐与一周', '1、8', '先定餐次和计划份额。只有一道配菜时先看贡献和缺口，配成完整一餐才能比。决定日常怎么吃，要看连续 7 天。'],
  [1, '五项权重', '1', '营养健康 35 分，制作便利 25 分，经济成本 20 分，清洗便利 12 分，口味与体验 8 分。风险不能靠分数抵消。'],
  [5, '入榜资格', '3', '先核实食品安全、长期营养风险和每款必吃版本的口味。已确认的否决优先于未知。口味均值低于 6 分淘汰，未试吃待验证。一般营养偏差标记需改良。'],
  [9, '切配与等待', '5.1、5.2', '动手按全部时间算，并行取最高系数。采购、收纳和洗碗也要计时。另列最长一次操作。便利还看操作、采购储存和决策容错。'],
  [13, '从小票到每份', '2、5.1', '按消耗毛重计费，留存可用部分以后再算，骨皮和报废别重复记。另计能源、耗材、配送和设备摊销。批次按实吃份数分摊。'],
  [17, '清洗归属', '6', '餐具一套算一件，内胆兼餐碗只洗一次就算一件。相同难度或区域同次只扣一次，台面与水槽合并。洗碗分钟只进时间。'],
  [21, '版本与试吃', '3、6', '现做与复热分开试吃，同版本看周期均值，另报最低一次。首尾合计至少 7 天且实吃同版本至少 3 次，才记录初步长期接受度。'],
  [25, '营养八项', '4', '能量 5、蛋白质 5、脂肪与碳水 4、纤维 3、维生素 5、矿物质 5、结构 4、限制项 4 分。各项独立封顶，另核风险。'],
  [29, '证据与区间', '7', '区分实测、有据估算和未知。缺测保留固定分母，按可行上下界计分。缺日不补零，分数仍为区间时不给正式等级。'],
  [33, '从单餐到整周', '4、7、8', '整周独立汇总。能量、蛋白质、脂肪与碳水、纤维和限制项逐日算分取平均，维生素与矿物质看日均摄入，食材按日和周分别去重。'],
  [37, '保留不同取舍', '7', '只比同目标、周期、餐次和证据水平的候选。保留原版，分别重算涨价、变慢和两者同时发生。没有其他方案五项都不差且至少一项更好，就保留在 Pareto 前沿。']
]

const formulas = [
  [0, '总分', '1、7', '五项相加满分 100 分。先过门槛，按未舍入总分划级，S、A、B、C、D 的起点为 95、90、80、70、60 分，低于 60 为 E。'],
  [1, '制作便利', '5', '时间 15 分 ＋ 操作 4 分 ＋ 采购储存 3 分 ＋ 决策容错 3 分。时间以外每满足一条得 1 分。'],
  [9, '折算时间', '5.1', '动手 ＋ 看守 × 0.8 ＋ 偶尔干预间隔 × 0.4 ＋ 自动等待 × 0.1 ＋ 完全不占时 × 0。日均折算 5、10、15、20、30、45 分钟依次得 15、14.5、14、13.5、8、0 分，节点间按直线算。'],
  [13, '经济成本', '5.1', '每份成本 ＝ 整批总成本 ÷ 实吃份数。日均 10、15、20、30、40、50 元依次得 20、18、15、10、5、0 分，节点间按直线算。'],
  [17, '清洗便利', '6', '件数从 5 分起，超过 2 件每多一件扣 1 分。难度从 4 分起，每类扣 1 分。环境从 3 分起，每区扣 1 分。各项最低 0 分。'],
  [21, '口味与体验', '6', '口味 × 0.4 ＋ 饱腹舒适 × 0.2 ＋ 长期接受 × 0.2。三项各按 0～10 分记录。'],
  ...nutrientCurves.map(c => [25, c.name + ' · ' + c.label, '4.1、4.2', '全天按 ' + c.unit + ' 计，' + c.formula + '。']),
  [29, '固定分母', '7', '已达标的 10 项维生素和 1 项未知，得 5 ×（10 ＋ 0～1）÷ 11，即 50/11～5 分。'],
  [33, '单餐份额', '8', '绝对量计分目标 × 计划份额。单餐折算时间和每份成本分别除以份额查曲线。清洗、供能比和安全上限不缩放。'],
  [39, '不利情景', '7', '涨价只将食材费用乘 1.2。变慢只将并行去重后的主动分钟乘 1.2，等待不变。']
]

const entries = rows => rows.map(([level, name, section, detail]) => ({ level, name, section, detail }))
const unlock = i => i ? 4 * i - 3 : 0
const order = [...new Set([...recipes.flatMap(recipe => Object.keys(recipe.grams).map(Number)), ...foods.map(f => f.id)])]
const books = {
  rules: ['规则', entries(rules)],
  foods: ['食材', order.map((id, i) => ({
    level: unlock(Math.floor(i / 6)), name: foods[id].name, image: ingredient(id), section: '2',
    detail: foodDetail(id) + '<p>每项摄入量 ＝ 每 100 g 含量 × 同状态实食克数 ÷ 100。</p>'
  }))],
  tools: ['厨具', devices.map((device, i) => ({
    level: unlock(i), name: device.name, image: equipment(i), section: '2、5、6',
    detail: `${device.detail}。搭配预设时这一段等 ${device.wait} 分钟，清点${device.wash.join('、')}。实际另记介入、清洗和能源费用。`
  }))],
  recipes: ['食谱', recipes.map((r, i) => ({
    level: i, name: r.name, image: meal(r.image), section: '2、8',
    detail: `一人午餐 · ${devices[r.device].name} · ${methods[r.method]}<p>${r.detail}</p>
      ${Object.entries(r.grams).map(([id, g]) => foods[id].name + ' ' + g + ' g').join('、')}。
      <small>按食材卡的可食生重或成品重记录。可在灶台选择同名预设试改。</small>`
  }))],
  formulas: ['公式', entries(formulas)]
}

export function atlas(root, book) {
  const [category, all] = books[book]
  const unlocked = all.filter(entry => !entry.level || state.stars[entry.level])
  const next = all[unlocked.length]
  root.innerHTML = `<h1>${category}图鉴</h1>
    <div class="choices">${Object.entries(books).map(([key, [title]]) =>
      `<button value="${key}" aria-pressed="${key === book}">${title}</button>`
    ).join('')}</div>
    <small>已解锁 ${unlocked.length} / ${all.length}${next ? ' · 通过第 ' + next.level + ' 关解锁更多' : ' · 已集齐'}</small>
    <div class="atlas">
      <article aria-live="polite"></article>
      <div class="entries">${unlocked.map(({ image, name }) =>
        `<button>${image ?? ''}${name}</button>`
      ).join('')}</div>
    </div>`
  for (const button of root.querySelectorAll('.choices button')) button.onclick = () => atlas(root, button.value)
  const buttons = root.querySelectorAll('.entries button')
  function read(i) {
    const { name, section, detail, image } = unlocked[i]
    const article = root.querySelector('article')
    article.innerHTML = `<small>评分标准 · 第 ${section} 节</small><h2>${image ?? ''}${name}</h2>${detail}`
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', i === index))
  }
  buttons.forEach((button, i) => button.onclick = () => read(i))
  read(0)
}
