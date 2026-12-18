import { scoreMeal } from '../../engine/meal.mjs'
import { riceMeal } from '../../examples/meal.mjs'
import { lunch } from '../lunch.mjs'
import { meal } from '../view.mjs'
import { bindWeekDrag } from '../week.mjs'
import { scoreBurden } from '../../engine/burden.mjs'
import { scoreWeek } from '../../engine/week.mjs'
import { rotation } from '../../examples/week.mjs'
import { calendar } from './calendar.mjs'
import { batch } from '../../examples/calendar.mjs'

const share = {
  title: '午餐份额先锁定',
  question: '两份午餐热量不同，什么时候确定比较份额？',
  prediction: ['吃完再推算', '选餐前先定'], expected: '选餐前先定',
  skills: ['营养健康', '经济成本', '制作便利', '清洗便利', '营养健康'],
  actual: '同目标、同餐次共用一个计划份额，不能按实际热量倒推。',
  goal: '三餐等分，锁定午餐份额并核算焖饭', bonuses: ['保留每份清洗分', '辨认不缩放项'],
  intro: '<p>全天目标 1,950 kcal，今天计划三餐等分，无加餐。先选比较口径。</p>',
  fields: [
    { label: '计划卡', options: ['锁定 1/3', '按热量倒推'], answer: '锁定 1/3',
      why: '候选要共用预定份额。三餐等分，回到计划卡锁定 1/3。' },
    { before: `<p>${meal(0)}原文焖饭 · 650 kcal，每份 5 元、折算 4 分钟，洗 3 件，只有油膜。</p>
        <p>${meal(17)}另一份午餐 · 680 kcal，每份 6 元、折算 3 分钟，洗 2 件，只有油膜。</p>
        <p>按第 8 节分别比较。请填写原文焖饭的结果。</p>`,
      label: '等效日均', options: ['5 元、4 分钟', '15 元、12 分钟'], answer: '15 元、12 分钟',
      why: '实际价格和时间都要除以份额。5 ÷ 1/3 ＝ 15 元，4 ÷ 1/3 ＝ 12 分钟。' },
    { label: '成本分、时间分', options: ['18、14.3', '20、15'], answer: '18、14.3',
      why: '15 元得 18 分。按 10 到 15 分钟的曲线插值，14.5 − 2 × 0.1 ＝ 14.3 分。' },
    { label: '每份清洗', options: ['按 9 件计', '10 分'], answer: '10 分',
      why: '清洗不再除以份额。按 3 件得 4 分，油膜扣 1 分，无额外区域，合计 4 ＋ 3 ＋ 3 ＝ 10 分。' },
    { label: '供能比与安全上限', options: ['都不缩放', '都乘份额'], answer: '都不缩放',
      why: '只有绝对量计分目标乘份额，保留原供能比范围与安全上限。' }
  ],
  bind(root, a) {
    for (const card of root.querySelectorAll('.sheet > p, .sheet > h2, fieldset:not(:first-of-type)')) {
      if (!card.previousElementSibling.matches('header')) card.hidden = a[0] !== '锁定 1/3'
    }
  },
  results(a) {
    if (a[0] !== '锁定 1/3') return []
    const other = lunch({ yuan: 6, active: 3, count: 2 })
    other.days[0].meals[0].nutrition.energy = 680
    return [
      { title: '原文焖饭 · 等效日均 15 元、12 分钟', result: scoreMeal(riceMeal) },
      { title: '另一份午餐 · 等效日均 18 元、9 分钟', result: scoreMeal(other) }
    ]
  }
}

const pack = {
  title: '周日分装',
  question: '上个周日做的四盒焖饭，最后一盒下周才吃。这周分多少？',
  prediction: ['整锅算本周', '只分本周消耗'], expected: '只分本周消耗',
  skills: ['经济成本', '清洗便利', '经济成本', '制作便利'],
  actual: '整批负担按实吃 4 份平分，只把本周消耗的 3 份记进来。',
  goal: '分好四盒并核算本周共用负担', bonuses: ['算单份成本', '补上各次复热'],
  intro: '<p>一锅共 20 元、动手 12 分钟、洗 6 件。已分装冷冻，安全已核。实吃 4 份，按盒号依次在本周一、三、五和下周一各吃一盒，每次另花 1 分钟动手复热。</p>',
  initial: () => ({ boxes: [0, 0, 0, 0] }),
  work: ({ boxes, selected }) => `<b>拖到对应周，或点盒子再点周</b>
    <div class="boxes">${boxes.map((week, i) => `<button aria-label="第 ${i+1} 盒" data-carry="${i}" aria-pressed="${selected === i}">
      ${meal(0)}第 ${i+1} 盒<small>${week ? '下周' : '本周'}</small></button>`).join('')}</div>
    <div class="choices">${['本周', '下周'].map((label, i) => `<button aria-label="${label}" data-land="${i}">
      ${label} ${boxes.filter(w => w === i).length} 份</button>`).join('')}</div>`,
  bind(root, { boxes, selected }, change) {
    const move = (i, week) => change({ boxes: boxes.with(+i, +week), selected: null })
    bindWeekDrag(root, move)
    for (const box of root.querySelectorAll('[data-carry]')) box.onclick = () => change({ selected: +box.dataset.carry })
    for (const week of root.querySelectorAll('[data-land]')) week.onclick = () => {
      if (selected != null) move(selected, week.dataset.land)
    }
  },
  fields: [
    { label: '共用负担', options: ['20 元、12 分钟、6 件', '15 元、9 分钟、4.5 件'],
      answer: '15 元、9 分钟、4.5 件', why: '整锅只取 3/4。20 ÷ 4 × 3 ＝ 15 元，12 ÷ 4 × 3 ＝ 9 分钟，6 ÷ 4 × 3 ＝ 4.5 件。' },
    { label: '单份成本', options: ['5 元', '6.67 元'], answer: '5 元',
      why: '按全部实吃份数平分，20 ÷ 4 ＝ 5 元。本周只吃 3 份也不改变分母。' },
    { label: '另补复热动手', options: ['不再另计', '3 次共 3 分钟'], answer: '3 次共 3 分钟',
      why: '共用动手仅含制作，另加 3 次复热各 1 分钟，本周含复热共 12 分钟。' }
  ],
  checks(a) {
    const moved = a.boxes.flatMap((week, i) => week ? [i + 1] : [])
    return [
      { label: '留给下周', value: moved.length ? '第 ' + moved.join('、') + ' 盒' : '无',
        ok: moved.length === 1 && moved[0] === 4, why: '下周那份留到下周。按实吃日期把第 4 盒移出本周，前三盒保留。' },
      ...this.fields.map(({ label, answer, why }, i) => ({ label, value: a[i], ok: a[i] === answer, why }))
    ]
  },
  review({ boxes }) {
    const portions = boxes.filter(w => !w).length
    if (!portions) return '<p>本周没有分到焖饭，请核对日期。</p>'
    const entry = { batchId: 'rice', portions, burden: { time: [], costs: [], wash: { items: [], difficulty: [], areas: [] } } }
    const { metrics } = scoreBurden({ scope: 'meal', share: 1, batches: { rice: batch }, days: [{ meals: [entry] }] })
    return `<h2>按你放的盒数复算</h2><p>整批 × ${portions}/4 ＝ ${metrics.costYuan} 元、${metrics.activeMin} 分钟、${metrics.washCount} 件，未含复热。</p>`
  }
}

const original = {
  title: '七张高分午餐单',
  goal: '选对周核算方法和原版结论', bonuses: ['复算种数分', '区分纤维和钙的周期'],
  question: '一周午餐每天都得 95 分，就能把这周定为 S 级吗？',
  prediction: ['平均七张午餐单', '先看完整一周'], expected: '先看完整一周',
  skills: ['营养健康'],
  actual: '午餐的分数只用于同类比较。整周须合并所有餐食，再按规定周期核算五维。',
  intro: `<p>另看第 9 节例二。早餐燕麦奶蛋，正餐轮换鸡腿焖饭、鱼或豆腐与蔬菜，另配鲜果。</p>
    <details open><summary>原版周记录 · 已核实安全、口味及营养风险</summary>
    <p>每日能量、蛋白质、脂肪与碳水满额，纤维 20 g，钠 2,200 mg，其余限制项满额。两项维生素达 89%，日均钙 656 mg，其余微量项满额。日均 9 种、周 20 种，六组达标。</p>
    <p>日均主动 10 分钟、自动等 20 分钟。操作、采购、决策依次 3、3、2 分。日均食材 13 元，其他 2 元。每餐洗 3 件，一类难度，无额外区域。体验三项依次 8、8、7。</p></details>`,
  fields: [
    { label: '周分从哪里来？', options: ['平均单餐总分', '独立核算五维'], answer: '独立核算五维',
      why: '只平均午餐遗漏了其他餐和周去重。即使集齐全部单餐分，也要回到原始摄入和负担，独立算周分。' },
    { label: '周轮换结论', options: ['95 分，S 级', '90.15 分，A 级，无需改良', '90.15 分，A 级，需改良'],
      answer: '90.15 分，A 级，需改良',
      why: '原版纤维每天差 5 g，日均钙还差 144 mg，钠每天超 200 mg。按复核属于一般偏差，需改良与 A 级并列。' },
    { label: '种数分', options: ['2 分', '1.55 分'], answer: '1.55 分',
      why: '日均和全周分别去重，9/12 ＋ 20/25 ＝ 1.55。六组达标的 2 分另计。' },
    { label: '纤维和钙', options: ['纤维逐日，钙按日均量', '都按日均量'], answer: '纤维逐日，钙按日均量',
      why: '纤维按天封顶后平均，某日多吃不能补回前一天的分。钙属于矿物质，按 7 天日均量计分。' }
  ],
  results: () => [{ title: '原版周轮换 · 全周独立汇总', result: scoreWeek(rotation) }]
}

export default { number: 9, title: '一周的智慧', levels: [share, pack, original, calendar] }
