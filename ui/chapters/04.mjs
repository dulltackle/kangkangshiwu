import { scoreBurden } from '../../engine/burden.mjs'
import { scoreWeek } from '../../engine/week.mjs'
import { rotation } from '../../examples/week.mjs'
import { scoreCard } from '../score.mjs'
import { plate, ledger, checklist, bindList } from './ledger.mjs'
import { esc } from '../view.mjs'

function rice(grams) {
  return plate({ costs: [{ kind: 'ingredient', yuan: 4 }, { kind: 'energy', yuan: 0.5 }] }, {
    eatenPortions: 3,
    burden: {
      costs: [{ kind: 'ingredient', price: 3, unit: '元/斤', purchasedG: 1000, stockG: 1000 - grams }],
      wash: { items: [], difficulty: [], areas: [] }, time: []
    }
  })
}

const stock = {
  title: '一袋米分几次用', goal: '按耗用量记本批米钱',
  bonuses: ['换算千克单价', '留下可用库存'],
  question: '一袋米只用掉四分之一，今天记多少钱？',
  prediction: ['整袋都记', '只记用掉的'], actual: '剩下的米下次再计，本批只花了 1.50 元米钱。',
  intro: `<p>米价每斤 3 元，1 斤是 500 g。原版按整袋 1 kg 记账，其实这批只取了 250 g，其余留到下次。</p>
    <small>实吃 3 份午餐 · 每份计划占全天 1/3，这批另配谷物 20 g。除米钱外，每份食材调味 4 元、能源 0.50 元。</small>`,
  initial: () => ({ grams: 1000 }),
  work: a => `<fieldset><legend>改版 · 拨动米秤</legend>
    <input aria-label="本批耗用" type="range" min="0" max="1000" step="50" value="${esc(a.grams)}" style="width:100%;height:44px">
    <output>耗用 ${esc(a.grams)} g</output></fieldset>`,
  bind(root, a, change) {
    const range = root.querySelector('input')
    range.oninput = () => { root.querySelector('output').textContent = '耗用 ' + range.value + ' g' }
    range.onchange = () => change({ grams: range.valueAsNumber }, false)
  },
  validate: a => Number.isFinite(a.grams) && a.grams >= 0 && a.grams <= 1000 ? '' : '请核实耗用量，最多只能用一袋。',
  fields: [
    { label: '每千克单价', options: ['1.50 元', '3 元', '6 元'] },
    { label: '库存留多少？', options: ['750 g', '250 g', '0 g'] }
  ],
  checks(a) {
    const amount = rice(a.grams).trace.find(row => row.line?.purchasedG).yuan
    return [
      { label: '米秤', value: `耗用 ${a.grams} g，本批米钱 ${amount.toFixed(2)} 元`, ok: amount === 1.5,
        why: '库存还能用。拨回实际取出的 250 g，半斤米按 3 × 0.5 记账。' },
      { label: '每千克单价', value: a[0], ok: a[0] === '6 元', why: '1 kg 有两斤，每斤 3 元，乘以 2 就是每千克的价钱。' },
      { label: '可用库存', value: a[1], ok: a[1] === '750 g', why: '从进货的 1,000 g 中扣除本批用掉的 250 g。' }
    ]
  },
  review: a => ledger(rice(1000), rice(a.grams))
}

function portion(eatenPortions) {
  return plate({ costs: [] }, { eatenPortions, burden: {
    costs: [{ kind: 'ingredient', yuan: 12 }, { kind: 'equipment', price: 300, lifetimeUses: 300, uses: 1 }],
    wash: { items: [], difficulty: [], areas: [] }, time: []
  } })
}

function freight(id, a) {
  const delivery = { kind: 'delivery', yuan: 4, allocation: { first: a.first / 4, second: a.second / 4 } }
  return scoreBurden({ id, scope: 'meal', share: 1 / 3,
    days: [{ meals: [{ burden: { costs: [delivery] } }] }] }).metrics.costYuan
}

const pot = {
  title: '算清这一锅', goal: '分摊本批食材和设备，算对每份费用',
  bonuses: ['核算每次摊销', '按 3∶1 分完另单配送费'],
  question: '做了 5 份，报废 1 份。还按 5 份分摊吗？',
  prediction: ['按出锅份数', '按实吃份数'], actual: '报废已经算进成本，只有吃掉的 4 份来分摊。',
  intro: `<p>原版按出锅的 5 份记账，实际有 1 份报废。食材共 12 元，已含报废损耗。设备买来 300 元，预计用 300 次，这锅用 1 次。</p>
    <small>一份午餐 · 计划份额 1/3 · 本次只核算这两项费用。</small>`,
  initial: () => ({ eaten: 5, first: null, second: null }),
  work: a => `<div class="time-inputs"><label>实吃份数<input type="number" min="1" max="5" name="eaten" value="${esc(a.eaten ?? '')}"></label></div>
    <h2>加星挑战 · 选做</h2><p>另有两案共享一笔配送费 4 元，甲、乙按 3∶1 分摊，不计入这锅。</p>
    <div class="time-inputs">${[['first', '甲'], ['second', '乙']].map(([key, name]) =>
      `<label>${name}案配送<input aria-label="${name}案配送" type="number" name="${key}" min="0" step="any" value="${esc(a[key] ?? '')}">元</label>`).join('')}</div>`,
  bind(root, a, change) {
    for (const input of root.querySelectorAll('input')) {
      input.oninput = () => {
        change({ [input.name]: input.value ? input.valueAsNumber : null }, false)
        root.querySelector('[role=alert]').textContent = ''
      }
    }
  },
  validate(a) {
    if (!Number.isInteger(a.eaten) || a.eaten < 1 || a.eaten > 5) return '实吃份数须为 1～5 的整数。'
    if ((a.first != null || a.second != null) && (a.first == null || a.second == null ||
      a.first < 0 || a.second < 0 || a.first + a.second !== 4)) return '配送分摊须非负，填齐两案且合计须为 4 元。'
  },
  fields: [{ label: '设备每次摊销', options: ['300 元', '1 元', '0.25 元'] }],
  checks(a) {
    const first = a.first == null ? null : freight('first', a)
    const second = a.second == null ? null : freight('second', a)
    return [
      { label: '实吃份数', value: a.eaten, ok: portion(a.eaten).metrics.costYuan === 3.25,
        why: '未吃的那份已算进 12 元食材费，不再另加一次。加上 1 元摊销，再除以 4 份，每份 3.25 元。' },
      { label: '每次摊销', value: a[0], ok: a[0] === '1 元', why: '购置价 300 元除以 300 次。先按每次核算，再由实吃份数分摊。' },
      { label: '共享采购', value: first == null ? '未填' : `甲 ${first} 元、乙 ${second} 元`, ok: first === 3 && second === 1,
        why: '配送分摊 · 甲 3 元、乙 1 元。按 3∶1 分成四等份，合计刚好是一笔配送费。' }
    ]
  },
  review: a => ledger(portion(5), portion(a.eaten))
}

function delivery(a) {
  return plate({
    costs: [
      { kind: 'takeout', yuan: 12 }, { kind: 'ingredient', yuan: 5, included: !a.raw },
      ...(a.ship ? [{ kind: 'delivery', yuan: 2 }] : [])
    ],
    wash: { items: ['一套餐具'], difficulty: [], areas: [] }
  })
}

const ticket = {
  title: '小票查重', goal: '留下真正要付的费用',
  bonuses: ['核对另单骨皮', '核对另单耗材'],
  question: '订单列了餐价、原料和配送，三行都加吗？',
  prediction: ['小票逐行相加', '先看看餐价包含什么'], actual: '只收餐费和另付配送，已含原料不再加。',
  intro: `<p>原版把三行都算了。午餐实付 12 元，内含原料 5 元，另付配送 2 元。计划份额 1/3。</p>
    <small>点击勾选或取消。带勾的项目会加到固定餐费上。</small>`,
  initial: () => ({ raw: true, ship: true, bone: true, pack: false }),
  work: a => checklist('外购午餐 · 餐费 12 元', { raw: '已含原料 5 元', ship: '另付配送 2 元' }, a) +
    '<h2>加星挑战 · 选做</h2><p>另单按毛重买鸡腿花了 6 元，骨皮折价 1 元，另付包装耗材 0.50 元。</p>' +
    checklist('自炊采购 · 毛重 6 元', { bone: '骨皮 1 元', pack: '包装 0.50 元' }, a),
  bind: bindList,
  checks(a) {
    const status = on => on ? '加计' : '不加'
    return [
      { label: '原料', value: status(a.raw), ok: !a.raw, why: '这 5 元已含在餐费里，去掉原料行即可。' },
      { label: '配送', value: status(a.ship), ok: a.ship, why: '餐费外还有实际支出。恢复另付配送，12 ＋ 2 ＝ 14 元。' },
      { label: '骨皮', value: status(a.bone), ok: !a.bone, why: '毛重已经包含骨皮，去掉重复的 1 元损耗。' },
      { label: '包装', value: status(a.pack), ok: a.pack, why: '包装另付，勾回 0.50 元耗材。' }
    ]
  },
  review(a) {
    const other = plate({ costs: [
      { kind: 'ingredient', yuan: 6 }, { kind: 'loss', yuan: 1, included: !a.bone },
      ...(a.pack ? [{ kind: 'supply', yuan: 0.5 }] : [])
    ] })
    return `<p>另单实计 ${other.metrics.costYuan.toFixed(2)} 元。两张单据分开核对。</p>` + ledger(delivery(ticket.initial()), delivery(a))
  }
}

const lunchPrice = recipe => recipe === '鸡腿焖饭' ? 4 : 6.5
function menu(recipe) {
  const plan = structuredClone(rotation)
  plan.summary.burden.ingredientYuan = 9 + lunchPrice(recipe)
  return scoreWeek(plan)
}

const budget = {
  title: '守住日均预算', goal: '换配方，日均全部支出不超过 15 元',
  bonuses: ['算出原版成本分', '核对改版月支出'],
  question: '在每日 15 元的预算里，食材正好花 15 元就够了吗？',
  prediction: ['只看食材', '还得留出其他支出'], actual: '日均 15 元也符合上限。食材之外还要算能源、耗材。',
  intro: `<p>原版午餐用三文鱼。连续 7 天，早晚餐食材合计每天 9 元，全天能源 1.50 元、耗材 0.50 元，其中午餐用能源 0.50 元。</p>
    <small>两套周记录均已独立核查和试吃，除费用外各项汇总相同。</small>
    <details><summary>查看成本曲线</summary>日均 10、15、20 元依次得 20、18、15 分。节点之间按直线计算。</details>`,
  initial: () => ({ 0: '三文鱼饭' }),
  fields: [
    { label: '本周轮换配方', options: [
      { text: '鸡腿焖饭', detail: '午餐食材 4 元', meal: 0 },
      { text: '三文鱼饭', detail: '午餐食材 6.50 元', meal: 4 }
    ], answer: value => menu(value).metrics.costYuan <= 15,
    why: '三文鱼饭方案加上能源和耗材，超出预算 2.50 元。换鸡腿焖饭，9 ＋ 4 ＋ 1.50 ＋ 0.50 ＝ 15 元。' },
    { label: '三文鱼饭方案成本分', options: ['18 分', '16.50 分', '15 分'], answer: '16.50 分',
      why: '日均 17.50 元在 15 和 20 元正中间，取两端 18 和 15 分的平均值。' },
    { label: '鸡腿焖饭方案 30 天花费', options: ['390 元', '450 元', '525 元'], answer: '450 元',
      why: '用全部日均费用乘以 30，别漏掉能源和耗材。' }
  ],
  review(a) {
    const row = (title, result, recipe) => {
      const { costYuan, monthlyYuan, washCount, weightedMin, activeMin } = result.metrics
      return `<article><h3>${title} · 日均 ${costYuan.toFixed(2)} 元</h3>
        <p>午餐每份 ${(lunchPrice(recipe) + 0.5).toFixed(2)} 元（食材 ${lunchPrice(recipe)} 元、能源 0.50 元）。全天食材 ${(costYuan - 2).toFixed(2)} 元、能源 1.50 元、耗材 0.50 元。成本 ${result.displayScores.cost} 分，月均按 30 天计 ${monthlyYuan.toFixed(2)} 元。</p>
        <p>平均每餐 ${washCount} 件，清洗 ${result.displayScores.cleaning} 分。日均主动 ${activeMin} 分钟，折算 ${weightedMin} 分钟。</p>
        ${scoreCard(result, title + '周记录')}</article>`
    }
    const original = menu('三文鱼饭'), revision = menu(a[0])
    return `<h2>时间分差 ${(revision.parts.burden.time[0] - original.parts.burden.time[0]).toFixed(2)}</h2>
      <div class="grid">${row('原版', original, '三文鱼饭')}${row('改版', revision, a[0])}</div>`
  }
}

export default { number: 4, title: '精打细算', levels: [stock, pot, ticket, budget] }
