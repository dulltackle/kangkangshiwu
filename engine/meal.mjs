import { scorePlan } from './result.mjs'

export function scoreMeal(plan, scenario) {
  const invalid = (path, reason) => ({ ok: false, errors: [{ path, reason }] })
  if (plan?.scope !== 'meal') return invalid('scope', '请选择单餐方案')
  if (plan.days?.length !== 1) return invalid('days', '单餐方案只能有一天')
  const meals = plan.days[0]?.meals
  if (!Array.isArray(meals) || meals.length !== 1) return invalid('days[0].meals', '请选择一餐')
  const meal = meals[0]
  if (typeof meal?.slot !== 'string' || !meal.slot.trim()) return invalid('days[0].meals[0].slot', '请注明餐次')
  if (meal.portions == null) return invalid('days[0].meals[0].portions', '请注明一人实际吃下的份数')
  const share = plan.share ?? 1 / 3
  const result = scorePlan({ ...plan, share }, scenario)
  if (!result.ok) return result
  const context = {
    slot: meal.slot, portions: meal.portions, targetKcal: plan.targetKcal,
    share, assumedShare: plan.share == null
  }
  if (context.assumedShare) result.pending.push('请核实计划份额，暂按 1/3 比较')
  const contribution = result.daily[0].intake
  const absent = Object.entries({
    wholeGrains: '全谷物及杂豆', vegetables: '蔬菜', fruit: '鲜果', milk: '奶类'
  }).filter(([key]) => contribution[key] === 0).map(([, name]) => name)
  const suggestions = absent.length ? ['其余餐优先核对' + absent.join('、') + '。'] : []
  const contributionOnly = meal.complete !== true || ['snack', 'side', 'drink', 'supplement'].includes(meal.slot)
  const rule = {
    section: '8', ...context, formula: '按一人实食，绝对量计分目标乘计划份额，供能比、安全上限与清洗不缩放'
  }
  if (contributionOnly) {
    const { status, reasons, gaps, nutrition, eligibility, evidence, evidenceLevel, risk } = result
    return {
      ok: true, origin: plan.origin, ...context, suggestions, contribution, contributionOnly, gaps, evidence, evidenceLevel, risk,
      status, reasons: [...reasons, '请先组合成完整一餐再比较'], rankable: false, grade: null,
      scores: null, total: null, displayScores: null, displayTotal: null,
      pending: [...eligibility.pending, ...nutrition.pending], daily: nutrition.daily,
      trace: [...eligibility.trace, ...nutrition.trace, rule]
    }
  }
  if (meal.burden?.weightedMin > 0) result.pending.push('请拆分主动与等待分钟，以便核算操作变慢情景')
  if (meal.burden?.costs?.some(line => line.unsplit)) result.pending.push('请拆分食材费用，以便核算食材涨价情景')
  result.trace.push(rule)
  return { ...result, ...context, suggestions, contribution, contributionOnly }
}
