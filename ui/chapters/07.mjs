import { nutrientCurves, nutrientScore, curveChart } from '../curves.mjs'
import { plate, bindPlate, validatePlate, missing, riceResult } from './rice.mjs'
import { scoreNutrition } from '../../engine/nutrition.mjs'
import { vitamins, minerals } from '../../engine/nutrition-reference.mjs'

const [fiber, sodium, fat] = nutrientCurves
const trials = [fiber, sodium, { ...sodium, key: 'extra', label: '另试总钠' }, fat]
const unit = c => c.unit === '%' ? '%' : ' ' + c.unit
const inRange = (x, c) => Number.isFinite(x) && x >= 0 && x <= c.max
const reading = (a, c) => inRange(a[c.key], c) ? a[c.key] : 0

const curves = {
  title: '三条曲线', goal: '找到纤维封顶点、钠开始失分的边界和脂肪满分段',
  bonuses: ['另试钠的首个零分点', '把脂肪调到满分段正中'],
  question: '纤维超额，能挽回总钠过多扣的分吗？',
  prediction: ['多吃纤维抵消钠', '各项分别封顶'], actual: '每项独立封顶，超出的纤维不能抵消钠。',
  intro: '<p>按全天目标拖动滑块。选出脂肪满分段，再试两项加星挑战。</p>',
  initial: () => ({ fiber: 10, sodium: 3000, extra: 1000, fat: 15 }),
  fields: [{ label: '脂肪供能比满分段', options: ['10%～20%', '20%～30%', '50%～65%'] }],
  work: a => `<div class="curve-grid">${trials.map((c, i) => `
    <label><b>${c.label}</b><output>${reading(a, c)}${unit(c)}</output>
      <small>${['刚好封顶', '不扣分的最大量', '加星 · 首次降到零分', '加星 · 满分段的中点'][i]}</small>
      <input aria-label="${c.label}" type="range" min="0" max="${c.max}" step="${c.step}" value="${reading(a, c)}">
      <small>0 ～ ${c.max}${unit(c)}</small></label>`).join('')}</div>`,
  bind(root, a, change) {
    root.querySelectorAll('.curve-grid input').forEach((input, i) => {
      input.oninput = () => { input.parentElement.querySelector('output').value = input.value + unit(trials[i]) }
      input.onchange = () => change({ [trials[i].key]: input.valueAsNumber }, false)
    })
  },
  checks: a => [
    { label: '纤维', value: a.fiber + ' g', ok: a.fiber === 25, why: '25 g 刚好拿满 3 分，再增加也独立封顶。' },
    { label: '总钠', value: a.sodium + ' mg', ok: a.sodium === 2000, why: '2000 mg 仍满分，超过才扣分。把滑块停在转折点。' },
    { label: '脂肪满分段', value: a[0], ok: a[0] === '20%～30%', why: '脂肪在 20%～30% 满分。看清两端，别用蛋白质或碳水的范围。' },
    { label: '钠的零分点', value: a.extra + ' mg', ok: a.extra === 4000, why: '上限的两倍即 4000 mg，之后保持零分。' },
    { label: '脂肪中点', value: a.fat + '%', ok: a.fat === 25, why: '25% 在 20% 与 30% 正中，得满分。' }
  ],
  review: a => `<h2>全天曲线 · 第 4 节</h2><div class="curve-grid">${trials.map(c => {
    const value = reading(a, c)
    const score = x => nutrientScore(c.key === 'extra' ? 'sodium' : c.key, x)
    return `<article><b>${c.name} · ${score(value).toFixed(2)} / ${c.limit}</b><small>${c.label} ${value}${unit(c)}</small>
      ${curveChart(c, value, score)}${c.formula}</article>`
  }).join('')}</div>`
}

const pairing = {
  title: '从空盘做午餐', goal: '配齐一餐，能量与蛋白质各得 5 分',
  bonuses: ['算例一蛋白质供能比', '分清鸡肉与整餐的蛋白质'],
  question: '一碗饭里，鸡肉提供的就是全部蛋白质吗？',
  prediction: ['鸡肉就是全部蛋白质', '还要计入其他食材'], actual: '米和蔬菜也提供蛋白质，先合计再算供能比。',
  intro: '<p>一人午餐 · 全天 1950 kcal 的 1/3。主食配肉或蛋，选厨具和做法。能量偏差控制在 5% 内，蛋白质供能占 10%～20%。</p>',
  initial: () => ({ grams: {}, serving: 0 }),
  work: plate, bind: bindPlate, validate: validatePlate,
  fields: [
    { before: '<p>第 9 节例一 · 生米 90 g，鸡腿肉 100 g，胡萝卜和西兰花各 90 g，电饭煲现做焖饭。按 4 kcal／g 算蛋白质供能。</p>',
      label: '例一的蛋白质供能比', options: ['11%', '16%', '26%'] },
    { label: '例一鸡肉与整餐蛋白质', options: ['18 g 与 18 g', '18 g 与 26 g', '26 g 与 26 g'] }
  ],
  checks(a) {
    const result = riceResult(a)
    const parts = result?.parts?.nutrition
    return [
      { label: '午餐', value: missing(a).join('、') || '已配齐', ok: !!parts, why: '配齐主食、肉或蛋，再选厨具和做法。配菜只能看贡献。' },
      { label: '能量与蛋白质', value: parts ? [parts.energy, parts.protein].map(p => p[0].toFixed(2)).join('、') : '尚未成餐',
        ok: parts?.energy[0] === 5 && parts.protein[0] === 5,
        why: '用主食把能量调到 650 kcal 附近。蛋白质至少 65/3 g，肉蛋至少提供 65/9 g，供能比保持在 10%～20%。' },
      { label: '例一供能比', value: a[0], ok: a[0] === '16%', why: '蛋白质按每克 4 kcal 算，26 × 4 ÷ 650 ＝ 16%。' },
      { label: '例一蛋白质', value: a[1], ok: a[1] === '18 g 与 26 g', why: '鸡肉贡献 18 g，另有米和蔬菜的 8 g，合计 26 g。' }
    ]
  },
  review(a) {
    const r = riceResult(a)
    if (!r) return ''
    const n = r.contribution
    return `<h2>你的配方 · ${+n.energy.toFixed(2)} kcal，蛋白质 ${+n.protein.toFixed(2)} g</h2>
      ${r.contributionOnly ? '' : `<p>营养 ${r.displayScores.nutrition} 分，蛋白质供能比 ${r.daily[0].ratios.protein.toFixed(2)}%。</p>`}`
  },
  results(a) {
    const result = riceResult(a)
    return result ? [{ title: '我的午餐', result }] : []
  }
}

function interval(pair) {
  return [...new Set(pair.map(n => n.toFixed(2)))].join('～')
}

const label = {
  title: '标签少了一栏', goal: '算出维生素区间，保留添加糖的证据状态',
  bonuses: ['核对矿物质分母', '避免食盐重复扣分'],
  question: '维生素 D 没有记录，可以直接从平均值中删掉吗？',
  prediction: ['删掉空栏', '保留全部项目'], actual: '空栏也占一个位置，分别算出最低与最高可能分。',
  intro: `<div class="curve-grid">
    <article><b>全天汇总 · 1950 kcal</b><p>11 项维生素只缺 D，9 项矿物质只缺碘。其余每项都刚好达到各自的计分目标。</p></article>
    <article><b>调味与标签</b><p>总糖 38 g，没写添加糖。总钠 1800 mg，已包含食盐。烹调油 25 g，反式脂肪 0 g。</p></article>
  </div>`,
  fields: [
    { label: '维生素组得分', options: ['5 分', '50/11 分', '50/11～5 分'], answer: '50/11～5 分',
      why: '分母固定为 11，缺项达成比例取 0～1，组分为 5 ×（10～11）÷ 11。删项或填零都会丢失不确定性。' },
    { label: '添加糖记多少？', options: ['38 g', '未知', '0 g'], answer: '未知',
      why: '总糖里还可能有天然糖。先查配料和厂家标注，不能全算成添加糖，也不能当零。' },
    { label: '矿物质分母', options: ['8', '9', '10'], answer: '9',
      why: '保留缺碘这一栏，固定除以 9。总钠另进限制项。' },
    { label: '已计入总钠的食盐', options: ['再扣一次', '不再另计'], answer: '不再另计',
      why: '按总钠核算一次，食盐不重复扣分。核对未入账的酱料即可。' }
  ],
  review() {
    const nutrition = { ...vitamins, ...minerals, vitaminD: null, iodine: null, energy: 1950, totalSugar: 38,
      sodium: 1800, oil: 25, transFat: 0 }
    const { parts, daily } = scoreNutrition({ scope: 'meal', share: 1, targetKcal: 1950, days: [{ meals: [{ nutrition }] }] })
    return `<h2>全天复算 · 第 4、7 节</h2>
      <p>维生素 ${interval(parts.vitamins)} / 5，矿物质 ${interval(parts.minerals)} / 5，限制项 ${interval(parts.limits)} / 4。</p>
      <p>添加糖 ${interval(daily[0].components.addedSugar)} / 1，克数和供能比取较低分。其余三项各得 1 分。</p>`
  }
}

const original = { grams: { rice: 90, chicken: 100 }, device: 0, method: 0, serving: 0 }
const rows = [
  ['energy', '能量', 5, ['4', '5'], '目标 650 kcal，按全天目标的 1/3。'],
  ['protein', '蛋白质', 5, ['5', '3'], '总量、供能比、来源三部分都达标。'],
  ['macros', '脂肪与碳水', 4, ['4', '3～4'], '两种必需脂肪酸缺测，保留 1 分区间。'],
  ['fiber', '膳食纤维', 3, ['2.16', '0.72'], '3 × 6 ÷（25/3）＝ 2.16。'],
  ['vitamins', '维生素', 5, ['0', '0～5'], '11 项均缺测，保留上下界。'],
  ['minerals', '矿物质', 5, ['0～5', '5'], '9 项均缺测，钠另计。'],
  ['structure', '单餐搭配', 4, ['2.5', '4'], '4 种、谷薯 90 g、蔬菜 180 g、肉类蛋白质 18 g，各得 1 分。'],
  ['limits', '限制项', 4, ['2.8～3.8', '3～4'], '总钠得 0.8 分，糖和油各 1 分，反式脂肪未知。']
]

function quiz(key, name, options, a) {
  return `<fieldset><legend>${name}</legend><div class="choices">${options.map(value =>
    `<button data-field="${key}" data-pick="${value}" aria-label="${value}" aria-pressed="${a[key] === value}">${value}</button>`
  ).join('')}</div></fieldset>`
}

const structure = {
  title: '补齐焖饭结构', goal: '恢复例一焖饭，单餐搭配得 4 分',
  bonuses: ['逐项核对八项得分', '确定改味后的试吃安排'],
  question: '午餐没放蔬菜，可以用这周的食物种数补分吗？',
  prediction: ['用整周种数补', '核算单餐搭配'], actual: '单餐搭配看种数、谷薯、蔬果和指定来源蛋白质，分开封顶。',
  intro: '<p><b>保留原版</b> · 一人午餐占 1/3，电饭煲现做焖饭，生米 90 g、鸡腿肉 100 g。只加胡萝卜和西兰花，各 90 g。</p>',
  initial: () => original, bind: bindPlate, validate: validatePlate,
  work: a => plate(a) + `<h2>加星挑战 · 选做</h2>
    <p>例一整餐 650 kcal，蛋白质 26 g，脂肪 18 g，可利用碳水 96 g，饱和脂肪 4 g，纤维 6 g，钠 800 mg。结合配方卡核对每项。</p>
    <div class="grid">${rows.map(([key, name, , options]) => quiz(key, name, options, a)).join('')}</div>
    ${quiz('taste', '改变味道后', ['沿用旧分', '重新试吃'], a)}`,
  checks(a) {
    const parts = riceResult(a)?.parts?.nutrition
    const recipe = { ...original.grams, carrot: 90, broccoli: 90 }
    const restored = Object.entries(recipe).every(([key, g]) => +a.grams[key] === g)
      && Object.keys(a.grams).length === 4 && !a.device && !a.method && !a.serving
    const incorrect = rows.filter(([key]) => !parts || interval(parts[key]).split('～').map(Number).join('～') !== a[key])
    return [
      { label: '单餐搭配', value: parts ? interval(parts.structure) + ' / 4' : missing(a).join('、'),
        ok: restored && parts?.structure[0] === 4,
        why: '保留大米和鸡肉的原量、厨具与做法，现做时各加 90 g 胡萝卜和西兰花。原版缺蔬菜，不能拿周结构代替单餐搭配。' },
      { label: '八项核对', value: incorrect.length ? '待核对 · ' + incorrect.map(row => row[1]).join('、') : '全部一致',
        ok: !incorrect.length, why: '按下方复算表逐行看。有缺测就保留区间。' },
      { label: '改变味道后', value: a.taste, ok: a.taste === '重新试吃', why: '改味或换复热方式后先查安全，再重新试吃，原版体验不能移用。' }
    ]
  },
  review(a) {
    const before = riceResult(original)
    const after = riceResult(a)
    if (!after || after.contributionOnly) return '<p>改版未成餐，补回原料、厨具和做法再复算。</p>'
    const summary = (title, r) => `<p><b>${title}营养 ${r.displayScores.nutrition} · ${title}总分 ${r.displayTotal}</b><br>
      ${title}每份 ${r.metrics.costYuan.toFixed(2)} 元，${title}折算 ${r.metrics.weightedMin} 分钟，${title}清洗 ${r.metrics.washCount} 件。</p>`
    return `<h2>复算八项</h2>
      ${summary('原版', before)}${summary('改版', after)}
      <table class="rice-recap"><thead><tr><th>营养</th><th>满分</th><th>原版</th><th>改版</th></tr></thead><tbody>
      ${rows.map(([key, name, max]) => `<tr><th>${name}</th><td>${max}</td><td>${interval(before.parts.nutrition[key])}</td>
        <td>${interval(after.parts.nutrition[key])}</td></tr>`).join('')}</tbody></table>
      <h2>例一核对 · 第 4、8、9 节</h2>${rows.map(([, name, , , reason]) => `<p><b>${name}</b> · ${reason}</p>`).join('')}`
  },
  results(a) {
    const result = riceResult(a)
    return [{ title: '原版 · 鸡腿焖饭', result: riceResult(original) }, ...(result ? [{ title: '改版 · 我的配方', result }] : [])]
  }
}

export default { number: 7, title: '营养实验室', levels: [curves, pairing, label, structure] }
