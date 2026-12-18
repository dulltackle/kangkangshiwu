import { lunch } from '../lunch.mjs'
import { scoreMeal } from '../../engine/meal.mjs'
import { scoreCard } from '../score.mjs'

export function plate(burden, batch, unsafeReason) {
  const plan = lunch()
  const meal = plan.days[0].meals[0]
  Object.assign(meal.burden, burden)
  if (burden.costs) delete plan.evidence
  if (unsafeReason) plan.versions.rice = { safety: { status: 'reject', reasons: [unsafeReason] }, tastings: [] }
  if (batch) {
    meal.batchId = 'pot'
    plan.batches = { pot: batch }
  }
  return scoreMeal(plan)
}

const kinds = { ingredient: '食材', loss: '损耗', takeout: '餐费', delivery: '配送', equipment: '设备', energy: '能源', supply: '耗材' }

function summary(name, result) {
  const { costYuan, washCount, washMin, activeMin, weightedMin } = result.metrics
  const { quantity, difficulty, areas, time } = result.parts.burden
  const costs = result.trace.flatMap(row => row.burden?.costs?.length ?
    result.trace.filter(line => row.burden.costs.includes(line.line)).map(({ line, yuan }) =>
      kinds[line.kind] + ' ' + (yuan * row.fraction).toFixed(2) + ' 元' + (line.included ? '（已含）' : '')) : [])
  return `<article><h3>${name} · 每份 ${costYuan.toFixed(2)} 元</h3>
    <p>${costs.join('、')}。成本 ${result.displayScores.cost} 分。</p>
    <p>洗具 ${washCount} 件，数量 ${quantity[0]} 分、难度 ${difficulty[0]} 分、环境 ${areas[0]} 分。清洗 ${result.displayScores.cleaning} 分。</p>
    <p>洗碗 ${washMin} 分钟，主动 ${activeMin} 分钟，折算 ${weightedMin} 分钟。时间 ${time[0].toFixed(2)} 分，便利 ${result.displayScores.convenience} 分。</p></article>`
}

export function ledger(original, revision) {
  const diff = (a, b) => (b > a ? '＋' : '') + (b - a).toFixed(2)
  return `<h2>每份变化</h2>
    <p>费用 ${diff(original.metrics.costYuan, revision.metrics.costYuan)} 元，清洗分差 ${diff(original.scores.cleaning[0], revision.scores.cleaning[0])}，
      时间分差 ${diff(original.parts.burden.time[0], revision.parts.burden.time[0])}。</p>
    <div class="grid">${summary('原版', original)}${summary('改版', revision)}</div>
    <div class="grid">${scoreCard(original, '原版明细')}${scoreCard(revision, '改版明细')}</div>`
}

export function checklist(label, options, answers) {
  return `<fieldset><legend>${label}</legend><div class="choices">${Object.entries(options).map(([key, text]) =>
    `<button aria-label="${text}" data-toggle="${key}" aria-pressed="${!!answers[key]}">${text}</button>`).join('')}</div></fieldset>`
}

export function bindList(root, a, change) {
  for (const button of root.querySelectorAll('[data-toggle]')) {
    const key = button.dataset.toggle
    button.onclick = () => change({ [key]: !a[key] })
  }
}
