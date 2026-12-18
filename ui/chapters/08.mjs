import { comparePlans } from '../../engine/compare.mjs'
import { scoreMeal } from '../../engine/meal.mjs'
import { scoreNutrition } from '../../engine/nutrition.mjs'
import { vitamins } from '../../engine/nutrition-reference.mjs'
import { lunch } from '../lunch.mjs'
import { esc, meal } from '../view.mjs'

const context = '<small>一人午餐 · 计划份额 1/3 · 全天 1,950 kcal · 食品安全与本餐明显风险已核查通过</small>'

function auditPlan() {
  const plan = lunch()
  const { nutrition, burden } = plan.days[0].meals[0]
  nutrition.transFat = null
  for (const [key, target] of Object.entries(vitamins)) nutrition[key] = target * plan.share
  nutrition.vitaminC = null
  burden.costs[0] = { kind: 'ingredient', price: 5.71, unit: '元/kg', grossG: 90 }
  burden.costs.push({ kind: 'ingredient', yuan: 4 })
  plan.evidence = {
    'days[0].meals[0].burden.time[0].minutes': { kind: 'measured', source: '秒表', unit: '分钟' },
    'days[0].meals[0].burden.time[1].minutes': { kind: 'measured', source: '秒表', unit: '分钟' },
    'days[0].meals[0].nutrition.transFat': { kind: 'unknown', source: '包装标签空白', unit: 'g' },
    'days[0].meals[0].burden.costs[0].price': {
      kind: 'estimated', source: '常规零售周报', date: '2026-10-25', unit: '元/kg', basis: '按历史报价乘生米用量'
    }
  }
  return plan
}

function vitaminReview(plan) {
  const item = (id, nutrients) => ({
    id, amount: 1, unit: '份', state: 'ready', profile: { per: 1, unit: '份', state: 'ready', nutrients }
  })
  const dish = plan.days[0].meals[0]
  dish.nutrition = { items: [
    item('rice', dish.nutrition), item('fruit', { energy: 50, vitaminC: 35 })
  ] }
  const result = scoreNutrition(plan)
  return `<p>加星复算 · 配果后维生素 C 已知下界 ${result.daily[0].atLeast.vitaminC} mg，
    维生素 ${result.parts.vitamins[0].toFixed(2)} 分。总摄入量仍未知，需另查过量风险。</p>`
}

const labels = ['实测', '有据估算', '未知']
const audit = {
  title: '核对证据',
  goal: '给计时、米价和反式脂肪贴证据标签',
  bonuses: ['保留明确零摄入', '核对补足项下界和风险'],
  question: '包装上没写反式脂肪，这一栏怎么填？',
  prediction: ['没标就记零', '先留空待查'],
  actual: '亲手计时可记实测。历史报价只能估算，未标出的含量留未知。',
  intro: context + `<div class="dialog">${meal(0)}<p><b>鸡腿焖饭 · 记录袋</b>
    秒表记下动手 3 分钟、洗碗 1 分钟。配方与原料记录确认添加糖 0 g，包装标签反式脂肪一栏空白。</p></div>
    <p>大米没留小票。按 2026 年 10 月 19～25 日常规零售周报的历史报价 5.71 元／kg，乘本餐生米 90 g。其他食材 4 元，能源 0.50 元。</p>`,
  fields: [
    { label: '当次计时', options: labels, answer: '实测',
      why: '秒表记录了这次动手和洗碗，按实测合计 4 分钟。' },
    { label: '大米单价', options: labels, answer: '有据估算',
      why: '报价不能替代当次小票。保留周报日期，按 5.71 × 0.09 估算米价。' },
    { label: '反式脂肪', options: [...labels, '记 0 g'], answer: '未知',
      why: '标签空白，缺少含量依据。请标未知，另找同款产品记录。' },
    { label: '添加糖', options: ['未知', '记 0 g'], answer: '记 0 g',
      why: '配方和原料都已核实，保留添加糖 0 g，与反式脂肪未知分开记。' },
    { before: '<p>另试配一份鲜果。焖饭的 11 项维生素中，10 项达标，C 未知。鲜果已提供 C 35 mg，本餐计分目标为 100/3 mg。</p>',
      label: '维生素 C', options: ['整项留未知', '满分，不用核查', '计满，另查过量'], answer: '计满，另查过量',
      why: '35 mg 已够本餐补足目标。仍需核查过量，继续查焖饭的含量。' }
  ],
  review() {
    const plan = auditPlan()
    const { limits, vitamins } = scoreMeal(plan).parts.nutrition
    return `<p>原餐 · 限制项 ${limits.map(n => n.toFixed(2)).join('～')} 分。维生素分母固定为 11，
      缺一项时得 50/11～5 分（${vitamins.map(n => n.toFixed(2)).join('～')}）。</p>` + vitaminReview(plan)
  },
  results: () => [{ title: '原餐 · 未配鲜果', result: scoreMeal(auditPlan()) }]
}

function untried(yuan = 5) {
  const plan = lunch({ yuan, active: 5, count: 2 })
  plan.days[0].meals[0].burden.wash.difficulty = []
  plan.versions.rice = { safety: { status: 'pass' }, tastings: [] }
  return plan
}

const slip = context + `<div class="dialog">${meal(0)}<p><b>鸡腿饭 · 试吃单全空</b>
  午餐任务单已核四项。营养 30、便利 22、成本 18、清洗 12，共 82 分。每份 5 元。</p></div>`
const eligibility = ['淘汰', '待验证', '门槛通过']
const bounds = {
  title: '试吃单全空',
  goal: '拖出总分上下界，判断能否入选',
  bonuses: ['判断正式等级', '找齐待补的体验记录'],
  question: '已知四项满分 92，拿了 82 分。能换算成百分制吗？',
  prediction: ['按已知比例放大', '保留未知的分值'],
  actual: '体验全空时仍占 0～8 分。未尝过的版本先待验证。',
  intro: slip + '<p>把两条滑块分别移到可能的最低分和最高分。每格 1 分。</p>',
  initial: () => ({ low: 80, high: 100 }),
  work: a => ['low', 'high'].map((key, i) => {
    const value = Number.isInteger(a[key]) ? a[key] : 90
    const name = i ? '上界' : '下界'
    return `<label><b>${name} · <span>${value}</span> 分</b>
      <input aria-label="${name}" name="${key}" type="range" min="80" max="100" value="${value}" style="width:100%;height:44px"></label>`
  }).join(''),
  bind(root, a, change) {
    for (const input of root.querySelectorAll('input[type=range]')) {
      input.oninput = () => { input.labels[0].querySelector('span').textContent = input.value }
      input.onchange = () => change({ [input.name]: input.valueAsNumber }, false)
    }
  },
  fields: [
    { label: '入选资格', options: eligibility, answer: '待验证',
      why: '口味从没测过，不能直接放行或淘汰。先待验证，安排试吃。' },
    { label: '正式等级', options: ['A 级', 'B 级', '无正式等级'], answer: '无正式等级',
      why: '即使上界够到 90 分，口味和总分仍不确定，先不定级。' },
    { label: '缺哪几项？', options: ['只缺口味', '口味、饱腹舒适、长期接受'], answer: '口味、饱腹舒适、长期接受',
      why: '试吃、餐后、重复食用分开记录，依次占 4、2、2 分。' }
  ],
  checks(a) {
    const [low, high] = scoreMeal(untried()).total
    return [
      { label: '下界', value: a.low, ok: a.low === low, why: '最低加 0 分，仍是 82 分。不能按 82 ÷ 92 放大。' },
      { label: '上界', value: a.high, ok: a.high === high, why: '最高加足体验 8 分，拖到 82 ＋ 8 ＝ 90 分。' },
      ...bounds.fields.map(({ label, answer, why }, i) => ({ label, value: a[i], ok: a[i] === answer, why }))
    ]
  },
  results: () => [{ title: '鸡腿饭 · 未试吃', result: scoreMeal(untried()) }]
}

function pairs() {
  const second = untried(6)
  second.days[0].meals[0].burden.operation[3] = null
  second.versions.rice.tastings = [{ taste: 8, comfort: 8 }]
  const uncertainty = { base: { weightedMin: { range: [4, 6], label: '切配' } } }
  return [
    comparePlans([{ ...untried(), id: '甲' }, { ...second, id: '乙' }]).base,
    comparePlans([{ ...lunch(), id: '丙', uncertainty }, { ...lunch({ active: 5 }), id: '丁' }]).base
  ]
}

const ranking = {
  title: '谁领先？',
  goal: '判断第一组能否分出高下',
  bonuses: ['判断第二组的计时误差', '找出优先复测的时段'],
  question: '拿两个区间的中点比，能排出先后吗？',
  prediction: ['按中点排名', '先看区间有没有重叠'],
  actual: '缺测时保留区间。两份确定分也要检查计时误差能否反转排名。',
  intro: context,
  work() {
    const [unknown, timed] = pairs()
    const scores = group => group.results.map(r => `${r.id} · ${r.displayTotal} 分`).join('　')
    return `<p><b>${scores(unknown)}</b><br>同为预估。甲缺三项体验，乙缺长期接受和烹饪介入次数。</p>
      <p><b>${scores(timed)}</b><br>另两份午餐均已核齐五项。丙折算 4 分钟，丁 5 分钟。
      丙的切配计时有漏按启动键的记录，折算可能达 6 分钟。其余计时已核实。</p>
      <details><summary>查看计时复测依据</summary>丙切配计为 3 分钟，录像显示可能早 2 分钟动手。两案洗碗都用 1 分钟。
      本餐折算分钟乘 3 查曲线，等效日均 10～20 分钟内每增加 1 分钟少 0.1 分。</details>`
  },
  fields: [
    { label: '第一组', options: ['甲的上界高', '乙的中点高', '无法判优'], answer: '无法判优',
      why: '中点没有实测依据，甲也可能只得 82 分。把两个区间叠起来看，补测后再比。' },
    { label: '第二组', options: ['丙稳胜', '接近', '并列'], answer: '接近',
      why: '丙现在高 0.30 分，多记 2 分钟会少 0.60 分。比较误差两端，别直接判胜或算成并列。' },
    { label: '复测哪段？', options: ['丁洗碗', '丙切配', '丙洗碗'], answer: '丙切配',
      why: '两份洗碗时间已核实。重看录像，核准丙开始切配的时刻。' }
  ],
  review() {
    const [unknown, timed] = pairs()
    const retest = scoreMeal(lunch({ active: 6 }))
    const [a, b] = unknown.results
    const low = Math.max(a.total[0], b.total[0]).toFixed(2)
    const high = Math.min(a.total[1], b.total[1]).toFixed(2)
    return `<p>第一组 · 交叠部分 ${low}～${high} 分。${esc(unknown.pairs[0].reason)}</p>
      <p>第二组 · 计足 6 分钟，丙降到 ${retest.displayTotal} 分。${esc(timed.pairs[0].reason)}</p>`
  },
  results: () => pairs().flatMap(group => group.results.map(result => ({ title: result.id + ' · 午餐', result })))
}

function tasted(taste) {
  const plan = untried()
  plan.versions.rice.tastings.push({ taste, date: '2026-12-01' })
  plan.evidence['versions.rice.tastings[0].taste'] = {
    kind: 'measured', source: '本版试吃单', date: '2026-12-01', unit: '分'
  }
  return scoreMeal(plan)
}

const retest = {
  title: '只够补一次记录',
  goal: '只补一项，优先解决口味门槛',
  bonuses: ['算出区间缩小多少', '另试低分记录并判资格'],
  question: '饭钱已经算清，试吃单还空着。先做什么？',
  prediction: ['再核价格', '补一次试吃'],
  actual: '复核原价不能解决口味门槛。口味实测 8 分能过线，饱腹舒适和长期接受仍未知。',
  intro: slip + '<p>从 82～90 分、待验证出发。只打开一份新记录，按本版试吃单或费用清单复算。</p>',
  fields: [
    { label: '补一项记录', options: [
      { text: '复核价格 5 元', detail: '费用清单 · 食材 4.50 元，能源 0.50 元' },
      { text: '补口味 8 分', detail: '本版试吃单 · 12 月 1 日，第一次吃' }
    ], answer: '补口味 8 分',
    why: value => value === '补口味 8 分'
        ? '8 分达到 6 分门槛。口味确定贡献 8 × 0.4 ＝ 3.2 分，另两项各留 0～2 分。'
        : '每份价格已知，仍缺试吃。撤销后改选本版口味记录。' },
    { label: '区间缩小多少？', options: ['3.2 分', '4 分', '8 分'], answer: '4 分',
      why: '补口味后，区间宽度从 8 分变成 4 分。用上界减下界，3.2 分只是口味贡献。' },
    { before: '<p>从空白试吃单另开一次尝试。只登记这次口味，和 8 分记录分开算。</p><div class="choices"><button id="low-taste">另试口味 5 分</button></div>',
      label: '另试后资格', options: eligibility, answer: (value, a) => a.lowTaste && value === '淘汰',
      why: (_, a) => a.lowTaste
        ? '5 分低于 6 分，直接淘汰。不能用其余两项未知推迟否决。'
        : '先点「另试口味 5 分」，再单独核对 6 分门槛。' }
  ],
  bind(root, a, change) {
    const button = root.querySelector('#low-taste')
    button.setAttribute('aria-pressed', !!a.lowTaste)
    button.onclick = () => change({ lowTaste: !a.lowTaste })
  },
  results(a) {
    const rows = [{ title: '补测前 · 试吃单全空', result: scoreMeal(untried()) }]
    if (a[0] === '复核价格 5 元') rows.push({ title: '复核后 · 价格未变', result: scoreMeal(untried()) })
    if (a[0] === '补口味 8 分') rows.push({ title: '补测后 · 口味 8 分', result: tasted(8) })
    if (a.lowTaste) rows.push({ title: '另试 · 口味 5 分', result: tasted(5) })
    return rows
  }
}

export default { number: 8, title: '未知的真相', levels: [audit, bounds, ranking, retest] }
