import { scorePlan } from './result.mjs'

const dayMs = 86400000
const dateOf = time => new Date(time).toISOString().slice(0, 10)
const invalid = (path, reason) => ({ ok: false, errors: [{ path, reason }] })
const advice = {
  S: '接近理想', A: '优先作为主力', B: '值得长期采用',
  C: '优先尝试改良', D: '偶尔采用', E: '不推荐'
}

function calendar(plan) {
  const input = plan.days ?? []
  if (plan.summary && (plan.origin !== 'game' || input.length)) {
    return invalid('summary', '教学周汇总不能与个人记录或逐日明细混用')
  }
  if (!Array.isArray(input) || input.length > 7) return invalid('days', '周方案限连续 7 天')
  const indices = []
  let start
  for (const [i, day] of input.entries()) {
    const path = `days[${i}].date`
    const next = (indices.at(-1) ?? -1) + 1
    if (next >= 7) return invalid(path, '记录已超过连续 7 天')
    if (day == null) {
      indices.push(next)
      continue
    }
    const time = Date.parse(day.date)
    if (!Number.isFinite(time) || dateOf(time) !== day.date) return invalid(path, '请填写有效的 YYYY-MM-DD 自然日')
    start ??= time - i * dayMs
    const index = (time - start) / dayMs
    if (index < next || index >= 7) return invalid(path, '请按连续 7 天的日期顺序记录，同一天只填一次')
    indices.push(index)
    if (day.meals == null) continue
    if (!Array.isArray(day.meals)) return invalid(`days[${i}].meals`, '请逐餐记录')
    for (const [j, meal] of day.meals.entries()) {
      const prefix = `days[${i}].meals[${j}]`
      if (typeof meal?.slot !== 'string' || !meal.slot.trim()) return invalid(prefix + '.slot', '请注明餐次')
      if (meal.portions == null) return invalid(prefix + '.portions', '请注明一人实际吃下的份数')
    }
  }
  const days = plan.summary ? [] : Array.from({ length: 7 }, (_, i) =>
    input[indices.indexOf(i)] ?? { date: start == null ? null : dateOf(start + i * dayMs), meals: null })
  return { ok: true, days, indices }
}

export function scoreWeek(plan, scenario) {
  if (plan?.scope !== 'week') return invalid('scope', '请选择连续 7 天的周方案')
  const week = calendar(plan)
  if (!week.ok) return week
  const { days, indices } = week
  const key = /^days\[(\d+)\]/
  const evidence = Object.fromEntries(Object.entries(plan.evidence ?? {}).map(([path, value]) =>
    [path.replace(key, (old, i) => indices[i] == null ? old : `days[${indices[i]}]`), value]))
  const result = scorePlan({ ...plan, days, evidence }, scenario)
  if (!result.ok) {
    for (const error of result.errors) error.path = error.path.replace(key, (_, i) => `days[${indices.indexOf(Number(i))}]`)
    return result
  }
  result.daily = result.daily.map((row, i) => ({ ...row, meals: days[i]?.meals ?? null, metrics: result.burden.daily[i] }))
  result.targetKcal = plan.targetKcal
  result.trace.push({
    section: '4.1、4.2、7',
    formula: '能量、蛋白质、脂肪与碳水、纤维、限制项逐日打分后取 7 天平均，维生素和矿物质按日均摄入量计分。食物种数按日和全周分别去重，整周独立汇总五项。'
  })
  const { sodium, calcium } = result.average
  result.suggestions = []
  if (sodium > 2000) result.suggestions.push('减少酱料并复核总钠。')
  if (result.parts.nutrition.fiber[1] < 3) result.suggestions.push('纤维不足的日子用杂豆替换部分精米，补充纤维。')
  if (calcium != null && calcium < 800) result.suggestions.push('按缺口调整奶类份量，复核日均钙摄入。')
  const missing = days.filter(day => !day.meals)
  const fasting = days.filter(day => day.meals?.length === 0)
  if (result.status === 'reject') result.adoption = '淘汰，不能长期采用。' + result.reasons.join('。')
  else if (missing.length) result.adoption = '缺少饮食记录，请补记 ' + (days[0].date ? missing.map(day => day.date).join('、') : '连续 7 天')
  else if (fasting.length) result.adoption = fasting.map(day => day.date).join('、') + ' 整日未进食，能量异常，仅作诊断。'
  else if (result.status === 'pending') result.adoption = '待验证，暂缓长期采用。' + result.reasons.join('。')
  else if (!result.rankable) result.adoption = '总分仍为区间，核实缺测项后再决定能否长期采用。'
  else if (result.needsImprovement) result.adoption = '先补足营养缺口并复核，再考虑作为长期主力。'
  else result.adoption = advice[result.grade] + '。长期重复前仍需核对每日异常和实际执行条件。'
  return result
}
