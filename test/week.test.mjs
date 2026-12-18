import test from 'node:test'
import assert from 'node:assert/strict'
import { scoreWeek } from '../engine/week.mjs'
import { rotation, improved } from '../examples/week.mjs'

test('重复日期、无效自然日、超过七天或跨周的日期退回核实', () => {
  for (const [dates, field] of [
    [['2026-02-28', '2026-02-28'], 'days[1].date'],
    [['2026-02-29'], 'days[0].date'],
    [['2026-12-31', '2027-01-07'], 'days[1].date'],
    [Array.from({ length: 8 }, (_, i) => '2026-01-0' + (i + 1)), 'days']
  ]) {
    const days = dates.map(date => ({ date, meals: null }))
    const result = scoreWeek({ scope: 'week', targetKcal: 1950, days })
    assert.equal(result.ok, false)
    assert.ok(result.errors.some(error => error.path === field && error.reason))
  }
})

function close([low, high], min, max = min) {
  assert.ok(Math.abs(low - min) < 1e-10, `${low} ≠ ${min}`)
  assert.ok(Math.abs(high - max) < 1e-10, `${high} ≠ ${max}`)
}

test('原文例二独立汇总五维，A 级与需改良并列，教学汇总不虚构逐日输入', () => {
  const result = scoreWeek(rotation)
  assert.equal(result.status, 'pass')
  assert.equal(result.rankable, true)
  assert.equal(result.grade, 'A')
  assert.equal(result.needsImprovement, true)
  close(result.scores.nutrition, 33.65)
  close(result.scores.convenience, 22.30)
  close(result.scores.cost, 18)
  close(result.scores.cleaning, 10)
  close(result.scores.experience, 6.20)
  close(result.total, 90.15)
  close(result.structure.counts, 1.55)
  assert.equal(result.metrics.monthlyYuan, 450)
  assert.deepEqual(result.daily, [])
  for (const gap of [/钠.*超出 200 mg/, /纤维.*差 5 g/, /钙.*差 144 mg/]) {
    assert.ok(result.gaps.some(line => gap.test(line)))
  }
})

test('可修正偏差要先补足，改味后未试吃只给诊断', () => {
  assert.match(scoreWeek(rotation).adoption, /补足.*长期/)
  const result = scoreWeek(improved)
  close(result.total, 84.20, 92.20)
  assert.equal(result.status, 'pending')
  assert.equal(result.rankable, false)
  assert.equal(result.grade, null)
  assert.match(result.adoption, /待验证.*口味/)
})

test('按已知缺口建议减钠、补纤维和钙，某项已补足就移除该项建议', () => {
  const plan = structuredClone(rotation)
  const advice = scoreWeek(plan).suggestions.join(' ')
  for (const gap of [/酱料.*钠/, /杂豆.*纤维/, /奶类.*钙/]) assert.match(advice, gap)
  plan.summary.nutrition.calcium = 800
  assert.doesNotMatch(scoreWeek(plan).suggestions.join(' '), /钙/)
})

test('主动变慢后只降 0.20 分，仍按实际总分从 A 降到 B', () => {
  const slow = scoreWeek(rotation, 'slow')
  assert.equal(slow.metrics.weightedMin, 14)
  close(slow.total, 89.95)
  assert.equal(slow.grade, 'B')
  const near = structuredClone(rotation)
  near.summary.burden.activeMin = 11.51
  const result = scoreWeek(near)
  close(result.total, 89.999)
  assert.equal(result.grade, 'B')
  assert.ok(Number(result.displayTotal) < 90)
})

function week() {
  const pass = { status: 'pass' }
  const version = { safety: pass, observedDays: 7, eatenCount: 7,
    tastings: [{ taste: 9, comfort: 8, acceptance: 7 }] }
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: '2026-12-0' + (i + 1), meals: [{
      id: 'main' + i, slot: 'lunch', versionId: 'fresh', portions: 1,
      nutrition: {
        energy: 1950, protein: 75, qualityProtein: 30, fat: 55, carbs: 280,
        saturatedFat: 8, linoleic: 10, ala: 1.5, fiber: i ? 30 : 0,
        sodium: i ? 1800 : 2300, addedSugar: 0, oil: 10, transFat: 0,
        vitaminA: 800, vitaminD: 10, vitaminK: 80, folate: 400, vitaminB12: 3,
        vitaminE: 14, vitaminB1: 1.5, vitaminB2: 1.5, niacin: 15, vitaminB6: 1.5, vitaminC: 100,
        calcium: i ? 900 : 200, phosphorus: 720, potassium: 2000, magnesium: 330,
        iron: 12, zinc: 13, copper: 1, iodine: 120, selenium: 60,
        foodIds: ['rice', 'oat', 'potato', 'greens', 'milk', 'nuts', 'fish', 'egg', 'chicken', 'fruit' + i],
        grains: 250, wholeGrains: 60, tubers: 60, vegetables: 350, darkVegetables: 200, fruit: 200,
        milk: 310, soy: 0, nuts: 30, fish: 50, eggs: 45, meat: 60
      },
      burden: {
        time: [{ kind: 'active', minutes: 5 }], costs: [{ kind: 'ingredient', yuan: 8 }],
        operation: [true, true, true, true], decision: [true, true, true],
        wash: { items: ['碗'], difficulty: [], areas: [] }
      }
    }]
  }))
  return { scope: 'week', origin: 'game', targetKcal: 1950, days,
    versions: { fresh: version }, review: pass, procurement: [true, true, true] }
}

test('周内纤维逐日封顶，钙按日均量计分，保留异常、版本、去重种数和六组达成比例', () => {
  const plan = week()
  const result = scoreWeek(plan)
  assert.equal(result.rankable, true)
  assert.match(result.daily[0].anomalies.join(' '), /钠.*2300/)
  assert.deepEqual(result.daily[0].meals, plan.days[0].meals)
  close(result.parts.nutrition.fiber, 18 / 7)
  assert.equal(result.average.calcium, 800)
  close(result.parts.nutrition.minerals, 5)
  assert.equal(result.structure.weeklyCount, 16)
  assert.equal(result.structure.dailyCount, 10)
  assert.deepEqual(Object.values(result.structure.groupRatios), Array(6).fill([1, 1]))
  assert.equal(result.grade, 'S')
  assert.match(result.adoption, /接近理想/)
})

test('跨周批次只计本周三份，最长一次不摊薄，加餐与补充剂计入当天并归属正餐清洗', () => {
  const plan = week()
  plan.batches = { rice: { eatenPortions: 4, burden: {
    costs: [{ kind: 'ingredient', yuan: 20 }], time: [{ kind: 'active', minutes: 12 }],
    wash: { items: ['锅', '盖', '铲', '刀', '板', '盘'], difficulty: [], areas: [] }
  } } }
  for (const day of plan.days.slice(0, 3)) day.meals[0].batchId = 'rice'
  for (const slot of ['snack', 'supplement']) {
    plan.versions[slot] = { ...plan.versions.fresh, required: false }
    plan.days[0].meals.push({
      id: slot, slot, versionId: slot, portions: 1, washTo: 'main0',
      nutrition: { energy: slot === 'snack' ? 100 : 0, calcium: 50 },
      burden: { costs: [{ kind: 'other', yuan: 1 }], time: [{ kind: 'auto', minutes: 10 }],
        wash: { items: [slot], difficulty: [], areas: [] } }
    })
  }
  const result = scoreWeek(plan)
  const first = result.daily[0]
  assert.deepEqual(first.meals, plan.days[0].meals)
  assert.equal(first.intake.energy, 2050)
  assert.equal(first.intake.calcium, 300)
  assert.equal(first.metrics.costYuan, 15)
  assert.equal(first.metrics.activeMin, 8)
  assert.equal(first.metrics.weightedMin, 10)
  assert.equal(first.metrics.washCount, 4.5)
  assert.equal(result.metrics.costYuan, 73 / 7)
  assert.equal(result.metrics.activeMin, 44 / 7)
  assert.equal(result.metrics.weightedMin, 46 / 7)
  assert.equal(result.metrics.longestMin, 12)
  assert.equal(result.metrics.washCount, 13.5 / 7)
  close(result.parts.burden.quantity, 4.5)
})

test('漏记日期保留未知和对应证据，不给零分也不借相邻日期补齐', () => {
  const plan = week()
  plan.days.splice(2, 1)
  plan.evidence = { 'days[2].meals[0].nutrition.sodium': { kind: 'unknown' } }
  const result = scoreWeek(plan)
  assert.equal(result.daily[2].date, '2026-12-03')
  assert.equal(result.daily[2].meals, null)
  assert.equal(result.daily[2].intake.energy, null)
  assert.equal(result.daily[2].metrics, null)
  assert.equal(result.daily[3].intake.sodium, null)
  assert.equal(result.daily[3].intake.energy, 1950)
  assert.equal(result.average.calcium, null)
  assert.equal(result.metrics.monthlyYuan, null)
  assert.equal(result.status, 'pending')
  assert.equal(result.rankable, false)
  assert.equal(result.grade, null)
  assert.match(result.adoption, /2026-12-03/)
  assert.equal(plan.days[2].date, '2026-12-04')
  plan.days[2].meals[0].portions = 0
  assert.equal(scoreWeek(plan).errors[0].path, 'days[2].meals[0].portions')
})

test('确认整日未进食时保留零值和能量异常，只能诊断，不能凭低开销入选', () => {
  const plan = week()
  plan.days[1].meals = []
  const result = scoreWeek(plan)
  const fasting = result.daily[1]
  assert.deepEqual(fasting.meals, [])
  assert.equal(fasting.intake.energy, 0)
  assert.equal(fasting.ratios.protein, null)
  assert.match(fasting.anomalies.join(' '), /未进食.*能量/)
  assert.equal(fasting.metrics.costYuan, 0)
  assert.equal(result.grade, null)
  assert.equal(result.rankable, false)
  assert.match(result.adoption, /2026-12-02.*能量异常/)
})

test('缺日或均值很高也不能抵消一款必吃版本的口味否决', () => {
  const plan = week()
  plan.days[0].meals[0].versionId = 'reheated'
  plan.versions.reheated = { ...plan.versions.fresh, tastings: [{ taste: 5, comfort: 8, acceptance: 7 }] }
  for (const missing of [false, true]) {
    if (missing) plan.days[1].meals = null
    const result = scoreWeek(plan)
    assert.equal(result.status, 'reject')
    assert.equal(result.rankable, false)
    assert.equal(result.grade, null)
    assert.match(result.adoption, /淘汰.*reheated.*口味/)
  }
})

test('资格已通过但成本仍是区间，暂缓长期采用', () => {
  const plan = week()
  plan.days[4].meals[0].burden.costs = null
  const result = scoreWeek(plan)
  assert.equal(result.status, 'pass')
  assert.equal(result.grade, null)
  assert.equal(result.rankable, false)
  assert.match(result.adoption, /区间.*核实/)
})

test('教学周汇总不能覆盖逐餐明细，单餐输入不能参与周评分', () => {
  for (const [plan, field] of [
    [{ ...week(), summary: rotation.summary }, 'summary'],
    [{ ...week(), scope: 'meal', share: 1 }, 'scope'],
    [{ ...rotation, origin: 'personal' }, 'summary']
  ]) {
    const result = scoreWeek(plan)
    assert.equal(result.ok, false)
    assert.ok(result.errors.some(error => error.path === field))
  }
})

test('缺日占位与全部缺记录仍给诊断，不能据此评为低开销', () => {
  const plan = week()
  plan.days[0] = null
  const result = scoreWeek(plan)
  assert.equal(result.daily[0].date, '2026-12-01')
  assert.equal(result.rankable, false)
  plan.days = []
  const empty = scoreWeek(plan)
  assert.equal(empty.metrics.costYuan, null)
  assert.match(empty.adoption, /请补记.*7 天/)
})

test('缺餐次或实吃份量指回原记录，避免错算正餐次数和分摊', () => {
  for (const field of ['slot', 'portions']) {
    const plan = week()
    delete plan.days[1].meals[0][field]
    const result = scoreWeek(plan)
    assert.equal(result.ok, false)
    assert.equal(result.errors[0].path, 'days[1].meals[0].' + field)
  }
})

test('解释周分时列出能量目标、各项周期和最大营养缺口', () => {
  const result = scoreWeek(rotation)
  assert.equal(result.targetKcal, 1950)
  assert.deepEqual(result.largestNutritionGaps.map(gap => gap.key), ['fiber'])
  assert.ok(result.trace.some(row => /纤维.*逐日.*矿物质.*日均/.test(row.formula)))
})
