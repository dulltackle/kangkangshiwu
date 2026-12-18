import test from 'node:test'
import assert from 'node:assert/strict'
import { scoreMeal } from '../engine/meal.mjs'
import { riceMeal } from '../examples/meal.mjs'

test('第 9 节例一，未试吃的鸡腿蔬菜焖饭只列诊断区间和其余餐缺口', () => {
  const result = scoreMeal(riceMeal)
  assert.equal(result.status, 'pending')
  assert.equal(result.grade, null)
  assert.equal(result.rankable, false)
  assert.deepEqual(result.displayScores, {
    nutrition: '21.96～33.96', convenience: '22.30', cost: '18.00', cleaning: '10.00', experience: '0.00～8.00'
  })
  assert.equal(result.displayTotal, '72.26～92.26')
  assert.deepEqual(result.total, [72.26, 92.26])
  assert.equal(result.daily[0].intake.protein, 26)
  assert.match(result.gaps.join(' '), /纤维.*19 g.*钠.*1200 mg/)
  assert.match(result.pending.join(' '), /口味/)
  assert.equal(result.metrics.costYuan, 5)
  assert.equal(result.metrics.weightedMin, 4)
  assert.ok(result.trace.some(row => row.section === '8' && row.minutes === 12 && row.yuan === 15))
})

test('例一保留原始数字，明确标为未知的成本和用时只给可行区间', () => {
  const plan = structuredClone(riceMeal)
  const prefix = 'days[0].meals[0].burden.'
  plan.evidence[prefix + 'costs[0].yuan'].kind = 'unknown'
  plan.evidence[prefix + 'weightedMin'] = { kind: 'unknown' }
  const result = scoreMeal(plan)
  assert.equal(result.metrics.costYuan, null)
  assert.deepEqual(result.scores.cost, [0, 20])
  assert.equal(result.metrics.weightedMin, null)
  assert.deepEqual(result.parts.burden.time, [0, 15])
  assert.match(result.pending.join(' '), /费用待核实/)
  assert.equal(plan.days[0].meals[0].burden.costs[0].yuan, 5)
})

test('零能量补充剂仅计营养贡献并查安全上限，不计算供能比或单餐得分', () => {
  const plan = structuredClone(riceMeal)
  const meal = plan.days[0].meals[0]
  meal.slot = 'supplement'
  meal.nutrition = { energy: 0, calcium: 2100 }
  const result = scoreMeal(plan)
  assert.equal(result.contribution.calcium, 2100)
  assert.equal(result.total, null)
  assert.equal(result.daily[0].ratios.protein, null)
  assert.match(result.daily[0].anomalies.join(' '), /钙 2100 mg，超过 UL 2000/)
})

function verifiedMeal() {
  const plan = structuredClone(riceMeal)
  const meal = plan.days[0].meals[0]
  Object.assign(meal.nutrition, {
    sodium: 500, transFat: 0, linoleic: 4, ala: 1, fiber: 9,
    vitaminA: 300, vitaminD: 4, vitaminK: 30, folate: 150, vitaminB12: 1, vitaminE: 5,
    vitaminB1: 0.5, vitaminB2: 0.5, niacin: 6, vitaminB6: 0.5, vitaminC: 40,
    calcium: 300, phosphorus: 250, potassium: 700, magnesium: 120, iron: 5,
    zinc: 5, copper: 0.3, iodine: 45, selenium: 21
  })
  meal.burden = {
    costs: [{ kind: 'ingredient', yuan: 10 }], time: [],
    operation: [true, true, true, true], decision: [true, true, true],
    wash: { items: [], difficulty: [], areas: [] }
  }
  plan.review = { status: 'pass' }
  plan.versions.rice = {
    safety: { status: 'pass' }, observedDays: 7, eatenCount: 3,
    tastings: [{ taste: 10, comfort: 10, acceptance: 10 }]
  }
  plan.evidence = {}
  return plan
}

test('完整一餐达到 90 分才入 A 级，临界分数保留足够小数', () => {
  const plan = verifiedMeal()
  const exact = scoreMeal(plan)
  assert.equal(exact.grade, 'A')
  assert.equal(exact.rankable, true)
  assert.equal(exact.displayTotal, '90.00')
  plan.days[0].meals[0].burden.costs[0].yuan = 10.001
  const below = scoreMeal(plan)
  assert.equal(below.grade, 'B')
  assert.equal(below.displayTotal, '89.9985')
})

test('保留按字段记录的估算依据，混合证据只列预估，资格仍单独核实', () => {
  const plan = verifiedMeal()
  const cost = 'days[0].meals[0].burden.costs[0].yuan'
  plan.evidence[cost] = { kind: 'measured', source: '题设小票', unit: '元' }
  assert.equal(scoreMeal(plan).evidenceLevel, 'measured')
  plan.evidence['days[0].meals[0].nutrition.protein'] = { kind: 'estimated', basis: '题设成分表', unit: 'g' }
  const result = scoreMeal(plan)
  assert.equal(result.evidenceLevel, 'estimated')
  assert.equal(result.grade, 'A')
  assert.deepEqual(result.evidence, plan.evidence)
  plan.versions.rice.safety = { status: 'reject', reasons: ['失温'] }
  const denied = scoreMeal(plan)
  assert.equal(denied.status, 'reject')
  assert.equal(denied.grade, null)
  assert.equal(denied.rankable, false)
  assert.match(denied.reasons.join(' '), /失温/)
})

test('未知份额只为比较暂用 1/3，不根据端上来的能量调整份额', () => {
  const plan = structuredClone(riceMeal)
  plan.share = null
  plan.days[0].meals[0].nutrition.energy = 975
  const result = scoreMeal(plan)
  assert.equal(result.ok, true)
  assert.equal(result.share, 1 / 3)
  assert.equal(result.assumedShare, true)
  assert.equal(result.slot, 'lunch')
  assert.equal(result.targetKcal, 1950)
  assert.equal(result.portions, 1)
  assert.equal(plan.share, null)
  assert.deepEqual(result.parts.nutrition.energy, [0, 0])
  assert.match(result.pending.join(' '), /计划份额/)
  plan.share = 0.5
  const planned = scoreMeal(plan)
  assert.equal(planned.assumedShare, false)
  assert.deepEqual(planned.parts.nutrition.energy, [5, 5])
  assert.deepEqual(planned.parts.nutrition.fiber, [1.44, 1.44])
  assert.deepEqual(planned.daily[0].ratios, result.daily[0].ratios)
  assert.deepEqual(planned.daily[0].anomalies.filter(a => a.includes('钠')), [])
  assert.deepEqual(planned.scores.cost, [20, 20])
  assert.deepEqual(planned.parts.burden.time, [14.7, 14.7])
  assert.deepEqual(planned.scores.cleaning, [10, 10])
  assert.equal(planned.metrics.costYuan, 5)
  assert.equal(planned.metrics.weightedMin, 4)
})

test('单餐缺少餐次、实吃份数、目标，或口径冲突时退回对应输入', () => {
  for (const [path, change] of [
    ['scope', plan => { plan.scope = 'week' }],
    ['days', plan => { plan.days.push({ meals: [] }) }],
    ['days[0].meals', plan => { plan.days[0].meals.push({}) }],
    ['days[0].meals[0].slot', (_, meal) => { meal.slot = ' ' }],
    ['days[0].meals[0].portions', (_, meal) => { meal.portions = null }],
    ['days[0].meals[0].portions', (_, meal) => { meal.portions = 0 }],
    ['share', plan => { plan.share = 0 }],
    ['share', plan => { plan.share = 1.1 }],
    ['targetKcal', plan => { plan.targetKcal = 0 }],
    ['days[0].meals[0].nutrition.energy', (_, meal) => { meal.nutrition.energy = 0 }],
    ['days[0].meals[0].burden.costs[0].yuan', (_, meal) => { meal.burden.costs[0].yuan = -5 }],
    ['versions.rice.tastings[0].taste', plan => { plan.versions.rice.tastings = [{ taste: 11 }] }]
  ]) {
    const plan = structuredClone(riceMeal)
    change(plan, plan.days[0].meals[0])
    const result = scoreMeal(plan)
    assert.equal(result.ok, false, path)
    assert.ok(result.errors.some(error => error.path === path && error.reason), path)
  }
})

test('配菜、零食和完整性不明的餐只列贡献与其余餐缺口，须组合成餐后再比较', () => {
  for (const [slot, complete] of [['lunch', false], ['lunch', null], ['snack', true], ['side', true]]) {
    const plan = verifiedMeal()
    Object.assign(plan.days[0].meals[0], { slot, complete })
    const result = scoreMeal(plan)
    assert.equal(result.contributionOnly, true)
    assert.equal(result.scores, null)
    assert.equal(result.total, null)
    assert.equal(result.rankable, false)
    assert.equal(result.grade, null)
    assert.equal(result.contribution.protein, 26)
    assert.match(result.gaps.join(' '), /纤维.*16 g/)
    assert.match(result.reasons.join(' '), /完整一餐/)
  }
})

test('五维与营养八项分别找确定的最大失分，保留并列，未知项不当零', () => {
  const sample = scoreMeal(riceMeal)
  assert.deepEqual(sample.largestGaps.map(gap => gap.key), ['convenience'])
  assert.deepEqual(sample.largestNutritionGaps.map(gap => gap.key), ['fiber'])
  assert.ok(Math.abs(sample.largestNutritionGaps[0].points - 0.84) < 1e-10)
  const plan = verifiedMeal()
  const { burden } = plan.days[0].meals[0]
  burden.costs[0].yuan = 5
  burden.operation = [true, true, false, false]
  const result = scoreMeal(plan)
  assert.deepEqual(result.largestGaps.map(gap => gap.key), ['convenience', 'cost'])
  assert.deepEqual(result.largestNutritionGaps, [])
})

test('从 S 到 E 均保留真实总分，门槛通过但存在区间仍不能排名', () => {
  const plan = verifiedMeal()
  const { burden, nutrition } = plan.days[0].meals[0]
  for (const [price, time, conditions, grade, total] of [
    [20 / 3, 0, true, 'S', 95], [10, 0, true, 'A', 90], [17, 0, true, 'B', 80],
    [17, 10, true, 'C', 73], [17, 15, true, 'D', 65], [17, 15, false, 'E', 58]
  ]) {
    burden.costs[0].yuan = price
    burden.time = [{ kind: 'active', minutes: time }]
    burden.operation.fill(conditions)
    burden.decision.fill(conditions)
    const result = scoreMeal(plan)
    assert.equal(result.grade, grade)
    assert.deepEqual(result.total, [total, total])
  }
  nutrition.vitaminC = null
  const uncertain = scoreMeal(plan)
  assert.equal(uncertain.status, 'pass')
  assert.equal(uncertain.rankable, false)
  assert.equal(uncertain.grade, null)
  assert.equal(uncertain.displayTotal, '57.55～58.00')
})

test('例一优先核对缺失的食物组，明确总价和折算分钟缺少拆分资料', () => {
  const result = scoreMeal(riceMeal)
  assert.match(result.suggestions.join(' '), /其余餐.*全谷物及杂豆.*鲜果.*奶类/)
  assert.match(result.pending.join(' '), /食材费用/)
  assert.match(result.pending.join(' '), /主动.*等待/)
  assert.equal(result.origin, 'game')
  const complete = verifiedMeal()
  Object.assign(complete.days[0].meals[0].nutrition, { wholeGrains: 50, fruit: 200, milk: 300 })
  const revised = scoreMeal(complete)
  assert.doesNotMatch(revised.suggestions.join(' '), /全谷物及杂豆|鲜果|奶类/)
  assert.doesNotMatch(revised.pending.join(' '), /食材费用|主动.*等待/)
})
