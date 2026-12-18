import test from 'node:test'
import assert from 'node:assert/strict'
import { scoreNutrition } from '../engine/nutrition.mjs'

const meal = (nutrition, share = 1, targetKcal = 1950) => ({
  scope: 'meal', targetKcal, share, days: [{ meals: [{ nutrition }] }]
})

function close([low, high], min, max = min) {
  assert.ok(Math.abs(low - min) < 1e-10, `${low} ≠ ${min}`)
  assert.ok(Math.abs(high - max) < 1e-10, `${high} ≠ ${max}`)
}

test('单餐能量以计划份额为准，偏差 5% 以内满分，30% 起零分', () => {
  for (const [energy, score] of [[350, 0], [400, 2], [475, 5], [525, 5], [600, 2], [650, 0]]) {
    close(scoreNutrition(meal({ energy }, 0.25, 2000)).parts.energy, score)
  }
})

test('补足独立封顶，脂肪供能比和添加糖供能比均按实食能量核算', () => {
  const input = {
    energy: 900, protein: 45, qualityProtein: 0, carbs: 112.5, saturatedFat: 15,
    linoleic: 8, ala: 0.3, fiber: 26, addedSugar: 27, oil: 30, transFat: 2
  }
  for (const [fat, sodium, score, limits] of [[10, 1000, 2.75, 3.8], [20, 2000, 3.25, 3.8],
    [30, 3000, 3.25, 3.3], [45, 4000, 2.75, 2.8], [60, 5000, 2.25, 2.8]]) {
    const { parts, daily } = scoreNutrition(meal({ ...input, fat, sodium }))
    close(parts.macros, score)
    close(parts.limits, limits)
    close(parts.protein, 3.076923076923077)
    close(parts.fiber, 3)
    assert.equal(daily[0].ratios.protein, 20)
  }
})

test('缺测与明确零分开，维生素和矿物质分别固定分母 11 和 9', () => {
  const intake = {
    vitaminA: 770, vitaminD: 10, vitaminK: 80, folate: 400, vitaminB12: 2.4,
    vitaminE: 14, vitaminB1: 1.4, vitaminB2: 1.4, niacin: 15, vitaminB6: 1.4,
    calcium: 800, phosphorus: 720, potassium: 2000, magnesium: 330,
    iron: 12, zinc: 12.5, copper: 0.8, iodine: 120
  }
  const missing = scoreNutrition(meal(intake)).parts
  close(missing.vitamins, 50 / 11, 5)
  close(missing.minerals, 40 / 9, 5)
  const explicit = scoreNutrition(meal({ ...intake, vitaminC: 0, selenium: 0 })).parts
  close(explicit.vitamins, 50 / 11)
  close(explicit.minerals, 40 / 9)
})

const rice = {
  energy: 650, protein: 26, qualityProtein: 18, sourceProtein: 18, fat: 18,
  carbs: 96, saturatedFat: 4, fiber: 6, sodium: 800, addedSugar: 0, oil: 5,
  count: 4, grains: 90, tubers: 0, vegetables: 180, fruit: 0, wholeGrains: 0, milk: 0
}

test('鸡腿蔬菜焖饭按单餐搭配和实食量复算，给出当天其余餐缺口', () => {
  const { parts, scores, daily, gaps } = scoreNutrition(meal(rice, 1/3))
  close(parts.energy, 5)
  close(parts.protein, 5)
  close(parts.macros, 3, 4)
  close(parts.fiber, 2.16)
  close(parts.vitamins, 0, 5)
  close(parts.minerals, 0, 5)
  close(parts.structure, 4)
  close(parts.limits, 2.8, 3.8)
  close(scores.nutrition, 21.96, 33.96)
  assert.equal(daily[0].ratios.protein, 16)
  assert.match(gaps.join(' '), /纤维.*19 g/)
  assert.match(gaps.join(' '), /钠.*1200 mg/)
  for (const word of ['全谷', '鲜果', '奶类']) assert.ok(gaps.some(gap => gap.includes(word)))
})

const milk = {
  id: 'milk', amount: 250, unit: 'mL', state: 'ready',
  profile: {
    unit: 'mL', per: 100, state: 'ready', source: '强化奶标签', version: '2026-10',
    basis: '按标签每百毫升折算', groups: { milk: 100 },
    nutrients: { energy: { value: 251.04, unit: 'kJ' }, protein: 3, sodium: 60, calcium: 100 }
  }
}

test('实食量或原料标签明确标注未知时，不以留存数字核定摄入量', () => {
  const plan = meal({ items: [milk] })
  const path = 'days[0].meals[0].nutrition.items[0]'
  plan.evidence = { [path + '.amount']: { kind: 'unknown' } }
  assert.equal(scoreNutrition(plan).average.calcium, null)
  plan.evidence = { [path + '.profile.nutrients.calcium']: { kind: 'unknown' } }
  const result = scoreNutrition(plan)
  assert.equal(result.average.calcium, null)
  assert.equal(result.average.protein, 7.5)
})

test('生重、液态标签、调味与补充剂按实际可食量汇入，换算依据可追溯', () => {
  const items = [
    milk,
    { id: 'rice', amount: 50, unit: 'g', state: 'raw', profile: {
      per: 100, unit: 'g', state: 'raw', source: '生米条目', groups: { grains: 100 },
      nutrients: { energy: 360, protein: 8, sodium: 0, fiber: 2 }
    } },
    { id: 'salt', role: 'seasoning', amount: 2, unit: 'g', state: 'ready',
      profile: { per: 1, state: 'ready', unit: 'g', nutrients: { energy: 0, protein: 0, sodium: 400 } } },
    { id: 'tablet', role: 'supplement', amount: 1, unit: '片', state: 'ready',
      profile: { per: 2, state: 'ready', unit: '片', nutrients: { energy: 0, protein: 0, sodium: 0,
        calcium: { value: 1.2, unit: 'g' } } } }
  ]
  const result = scoreNutrition(meal({ items }))
  const { intake, atLeast } = result.daily[0]
  assert.equal(intake.energy, 330)
  assert.equal(intake.protein, 11.5)
  assert.equal(intake.sodium, 950)
  assert.equal(intake.count, 2)
  assert.equal(intake.grains, 50)
  assert.equal(intake.milk, 250)
  assert.equal(intake.calcium, null)
  assert.equal(atLeast.calcium, 850)
  close(result.parts.minerals, 5/9, 5)
  assert.match(JSON.stringify(result.trace), /强化奶标签.*2026-10.*按标签每百毫升折算/)
})

test('无效用量、目标、分母、生熟状态和单位冲突指回原字段', () => {
  const withMilk = change => meal({ items: [{ ...milk, ...change }] })
  for (const [plan, field] of [
    [withMilk({ amount: -1 }), 'items[0].amount'],
    [withMilk({ unit: 'g' }), 'items[0].unit'],
    [withMilk({ state: 'raw' }), 'items[0].state'],
    [withMilk({ profile: { ...milk.profile, per: 0 } }), 'items[0].profile.per'],
    [meal({ sodium: { value: 30, unit: 'mL' } }), 'nutrition.sodium'],
    [meal({ protein: -1 }), 'nutrition.protein'],
    [meal({ energy: 0 }), 'nutrition.energy'],
    [meal({}, 0), 'share'], [meal({}, 1, -1), 'targetKcal']
  ]) {
    const result = scoreNutrition(plan)
    assert.equal(result.ok, false, field)
    assert.ok(result.errors.some(e => e.path.endsWith(field) && e.reason), field)
  }
})

const week = fn => ({
  scope: 'week', targetKcal: 1950,
  days: Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-0${i+1}`, meals: fn(i)?.map(nutrition => ({ nutrition })) ?? null
  }))
})

test('周内正餐与加餐合并，纤维逐日封顶，而钙按日均摄入量', () => {
  const plan = week(i => [
    { energy: 1800, fiber: i ? 25 : 0, calcium: i ? 700 : 0, sodium: i ? 1500 : 2500 },
    { energy: 150, fiber: i ? 5 : 0, calcium: 200, sodium: 0 }
  ])
  const n = scoreNutrition(plan)
  close(n.parts.energy, 5)
  close(n.parts.fiber, 18/7)
  close(n.parts.minerals, 5/9, 5)
  assert.equal(n.average.calcium, 800)
  assert.equal(n.daily[0].intake.fiber, 0)
  assert.match(n.daily[0].anomalies.join(' '), /钠.*2500/)
  assert.equal(n.daily[1].intake.fiber, 30)
  plan.days[0].meals = null
  const missing = scoreNutrition(plan)
  close(missing.parts.fiber, 18/7, 3)
  assert.equal(missing.average.calcium, null)
  assert.equal(missing.daily[0].intake.fiber, null)
  assert.match(missing.pending.join(' '), /2026-12-01/)
  plan.days[0].meals = []
  const fasting = scoreNutrition(plan)
  assert.equal(fasting.ok, true)
  assert.equal(fasting.daily[0].ratios.protein, null)
  close(fasting.daily[0].parts.energy, 0)
  close(fasting.daily[0].parts.protein, 0, 1)
  close(fasting.parts.energy, 30/7)
  assert.equal(fasting.daily[0].intake.energy, 0)
  assert.match(fasting.daily[0].anomalies.join(' '), /未进食.*能量/)
})

test('按日周去重，重复做法、点缀与调味不凑种数，六组食物各按原周期', () => {
  const food = (id, groups, role) => ({
    id, role, amount: 1, unit: '份', state: 'ready',
    profile: { unit: '份', per: 1, state: 'ready', groups, nutrients: { energy: 90 } }
  })
  const plan = week(i => [
    { items: [
      food('米', { grains: 200, wholeGrains: 60 }), food('薯', { tubers: 50 }),
      food('菜', { vegetables: 300, darkVegetables: 150 }), food('奶', { milk: 300 }),
      food('坚果', { nuts: 30 }), food('点缀', {}, 'garnish')
    ] },
    { items: [
      food('米', { grains: 50 }), food('水果' + i, { fruit: 210 }),
      food('鱼', { fish: 50 }), food('蛋', { eggs: 45 }), food('鸡', { meat: 60 }),
      food('盐', {}, 'seasoning')
    ] }
  ])
  const n = scoreNutrition(plan)
  assert.equal(n.average.count, 9)
  assert.equal(n.structure.weeklyCount, 15)
  assert.equal(n.structure.fishMeals, 7)
  assert.equal(n.structure.animalDaily, 155)
  assert.equal(n.structure.animalInRange, true)
  close(n.parts.structure, 3.35)
  for (const day of plan.days) day.meals[0].nutrition.items[2].profile.groups = {}
  close(scoreNutrition(plan).parts.structure, 3.35 - 1/3)
})

test('依据复核区分一般偏差与长期严重风险，不把单次低于推荐量或高于上限当成淘汰', () => {
  const plan = week(i => [{ energy: 1900, protein: i ? 65 : 44, calcium: i ? 800 : 2100 }])
  const unknown = scoreNutrition(plan)
  assert.equal(unknown.risk.status, 'pending')
  assert.match(unknown.risk.clearance, /来源.*频率.*持续/)
  assert.match(unknown.daily[0].anomalies.join(' '), /蛋白质.*EAR/)
  assert.match(unknown.daily[0].anomalies.join(' '), /钙.*UL/)
  const check = unknown.risk.checks.find(c => c.key === 'protein')
  assert.equal(check.amount, 62)
  assert.equal(check.ear, 60)
  assert.equal(check.rni, 65)
  const review = { status: 'pass', reasons: ['已复核，仅为可修正偏差'], needsImprovement: true }
  const passed = scoreNutrition({ ...plan, review })
  assert.equal(passed.risk.status, 'pass')
  assert.equal(passed.needsImprovement, true)
  const rejected = scoreNutrition({ ...plan, review: { status: 'reject', reasons: ['确认长期重复超过适用上限'] } })
  assert.equal(rejected.risk.status, 'reject')
  assert.match(rejected.risk.reasons[0], /确认长期重复/)
  assert.deepEqual(rejected.scores, passed.scores)
})

test('另核对表 9 全部适用上限与不计分项，总当量不直接套用特殊剂型上限', () => {
  const input = {
    energy: 900, vitaminA: 4000, folate: 2000, niacin: 400, calcium: 900,
    retinol: 2900, syntheticFolate: 1001, nicotinicAcid: 32, nicotinamide: 312,
    addedSugar: 22.5, saturatedFat: 10, transFat: 2, oil: 30, sodium: 2000
  }
  const n = scoreNutrition(meal(input, 1/3))
  const checks = new Map(n.risk.checks.map(c => [c.key, c]))
  for (const [key, ul] of Object.entries({
    retinol: 3000, vitaminD: 50, vitaminE: 700, nicotinicAcid: 35, nicotinamide: 310,
    syntheticFolate: 1000, vitaminB6: 60, vitaminC: 2000, calcium: 2000, phosphorus: 3500,
    iron: 42, iodine: 600, zinc: 40, selenium: 400, copper: 8, fluoride: 3.5,
    manganese: 11, molybdenum: 900, choline: 3000
  })) assert.equal(checks.get(key).ul, ul, key)
  for (const key of ['pantothenicAcid','biotin','chloride','chromium','n3','n6','dhaEpa','water','totalWater']) {
    assert.equal(checks.get(key).amount, null)
  }
  const anomalies = n.daily[0].anomalies.join('；')
  assert.match(anomalies, /合成叶酸[^；]*UL/)
  assert.match(anomalies, /烟酰胺[^；]*UL/)
  assert.doesNotMatch(anomalies, /(钙|维生素 A|烟酸)[^；]*UL/)
  assert.match(anomalies, /饱和脂肪[^；]*10%/)
  assert.match(anomalies, /添加糖[^；]*10%/)
  assert.match(n.pending.join(' '), /胆碱/)
  const extra = { n3: 1, n6: 5, dhaEpa: 250, water: 1500, totalWater: 2700, choline: 450 }
  assert.deepEqual(scoreNutrition(meal({ ...input, ...extra }, 1/3)).scores, n.scores)
})

const rotation = {
  full: ['energy', 'protein', 'macros', 'groups', 'addedSugar', 'oil', 'transFat'],
  fiber: 20, sodium: 2200, vitaminRatios: [0.89, 0.89, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  calcium: 656, otherMineralsFull: true, dailyCount: 9, weeklyCount: 20
}
const summary = nutrition => ({
  scope: 'week', origin: 'game', targetKcal: 1950, summary: { nutrition },
  review: { status: 'pass', needsImprovement: true, reasons: ['已核实为一般偏差'] }
})

test('原文周轮换按统计量复算八项，保留改良方向，改良版可另行试算', () => {
  const n = scoreNutrition(summary(rotation))
  for (const [key, value] of Object.entries({
    energy: 5, protein: 5, macros: 4, fiber: 2.4, vitamins: 4.9, minerals: 4.9, structure: 3.55, limits: 3.9
  })) close(n.parts[key], value)
  close(n.scores.nutrition, 33.65)
  close(n.structure.counts, 1.55)
  assert.equal(n.needsImprovement, true)
  assert.equal(n.risk.status, 'pass')
  for (const name of ['钠', '纤维', '钙']) assert.ok(n.gaps.some(line => line.includes(name)))
  close(scoreNutrition(summary({ ...rotation, fiber: 30, dailyCount: 12 })).scores.nutrition, 34.5)
  close(scoreNutrition(summary({ full: Object.keys(n.parts) })).scores.nutrition, 35)
  assert.deepEqual(n.daily, [])
  assert.equal(scoreNutrition({ ...summary(rotation), origin: 'personal' }).ok, false)
  assert.equal(scoreNutrition({ ...summary(rotation), days: [{ meals: [{ nutrition: rice }] }] }).ok, false)
})

test('核对实食证据的单位，列出缺测、换算与计分依据，不把总糖当添加糖', () => {
  const plan = meal({ ...rice, totalSugar: 0, addedSugar: null }, 1/3)
  const field = 'days[0].meals[0].nutrition.fiber'
  plan.evidence = { [field]: { kind: 'estimated', source: '成分表', unit: 'g', basis: '按实食量估算' } }
  const n = scoreNutrition(plan)
  close(n.parts.limits, 1.8, 3.8)
  const trace = JSON.stringify(n.trace)
  assert.match(trace, /成分表.*按实食量估算/)
  assert.match(trace, /4.1/)
  assert.match(trace, /4.2/)
  assert.match(trace, /供能比/)
  for (const name of ['添加糖','反式脂肪','亚油酸','α-亚麻酸']) assert.ok(n.pending.some(row => row.includes(name)))
  plan.evidence[field].unit = 'mL'
  assert.equal(scoreNutrition(plan).ok, false)
  plan.evidence[field] = { kind: 'unknown' }
  close(scoreNutrition(plan).parts.fiber, 0, 3)
})

test('按表 9 脚注换算营养当量，资料不足时保留已知量及待核实部分', () => {
  const input = {
    retinol: 200, supplementBeta: 120, foodBeta: 2400, otherProvitaminA: 1200,
    alphaTocopherol: 4, betaTocopherol: 8, gammaTocopherol: 10, deltaTocopherol: 50, alphaTocotrienol: 10,
    naturalFolate: 100, syntheticFolate: 200, niacinMg: 10, tryptophan: 240
  }
  const n = scoreNutrition(meal(input))
  assert.equal(n.average.vitaminA, 510)
  assert.equal(n.average.vitaminE, 13)
  assert.equal(n.average.folate, 440)
  assert.equal(n.average.niacin, 14)
  const incomplete = scoreNutrition(meal({ naturalFolate: 401, vitaminA: { value: 50, unit: 'IU' } }))
  assert.equal(incomplete.average.vitaminA, null)
  assert.equal(incomplete.average.folate, null)
  close(incomplete.parts.vitamins, 5/11, 5)
})

test('豆制品按蛋白质折干豆，食盐按标签计钠一次，果汁不折鲜果', () => {
  const tofu = {
    id: 'tofu', unit: 'g', amount: 100, state: 'ready',
    profile: { per: 100, unit: 'g', state: 'ready', drySoyProteinPer100g: 36,
      groups: {}, nutrients: { protein: 9, energy: 90, sodium: 10 } }
  }
  const salt = {
    id: 'salt', role: 'seasoning', amount: 5, unit: 'g', state: 'ready',
    profile: { per: 1, state: 'ready', unit: 'g', nutrients: { salt: 1, energy: 0, protein: 0 } }
  }
  const juice = { ...milk, id: 'juice', profile: { ...milk.profile, groups: {} } }
  const n = scoreNutrition(meal({ items: [tofu, salt, juice] }))
  assert.equal(n.average.soy, 25)
  assert.equal(n.average.fruit, 0)
  assert.equal(n.average.qualityProtein, 9)
  assert.equal(n.average.sourceProtein, 9)
  assert.equal(n.average.sodium, 2160)
  const withLabel = { ...salt, profile: { ...salt.profile, nutrients: { salt: 1, sodium: 398 } } }
  assert.equal(scoreNutrition(meal({ items: [tofu, withLabel] })).average.sodium, 2000)
  assert.equal(scoreNutrition(meal({ items: [{ ...tofu,
    profile: { ...tofu.profile, drySoyProteinPer100g: 0 } }] })).ok, false)
})

test('直接记录成餐营养时，保留实吃原料标识做日周去重，未给标识只列区间', () => {
  const plan = week(i => [{ energy: 500, foodIds: ['米','蛋','米'] },
    { energy: 1200, foodIds: ['蛋', '菜' + i] }])
  const known = scoreNutrition(plan)
  assert.equal(known.average.count, 3)
  assert.equal(known.structure.weeklyCount, 9)
  close(known.structure.counts, 0.61)
  plan.days[0].meals[1].nutrition = { energy: 1200, count: 2 }
  const incomplete = scoreNutrition(plan)
  assert.equal(incomplete.structure.weeklyCount, null)
  close(incomplete.structure.counts, 0.32 + 20/84, 0.4 + 22/84)
})

test('按单餐绝对量目标列出微量达成比例和限制分，供能比及风险上限保持全天口径', () => {
  const n = scoreNutrition(meal({ ...rice, calcium: 100 }, 0.25))
  const check = n.risk.checks.find(c => c.key === 'calcium')
  assert.equal(check.scoreTarget, 200)
  assert.equal(check.ul, 2000)
  close(check.achievement, 0.5)
  close(n.daily[0].components.sodium, 0.4)
  close(n.daily[0].components.proteinRatio, 1)
  close(n.daily[0].components.transFat, 0, 1)
  close(n.daily[0].components.addedSugar, 1)
})

test('剂量不清时不视为零，保留已知下界；已确认不吃的原料不计入', () => {
  const tablet = {
    id: 'tablet', role: 'supplement', unit: '片', state: 'ready', amount: null,
    profile: { unit: '片', per: 1, state: 'ready', nutrients: { energy: 0, calcium: 300 } }
  }
  const n = scoreNutrition(meal({ items: [milk, tablet, { ...milk, id: 'other', amount: 0 }] }))
  assert.equal(n.average.energy, 150)
  assert.equal(n.average.calcium, null)
  assert.equal(n.daily[0].atLeast.calcium, 250)
  assert.equal(n.average.count, 1)
  assert.match(n.pending.join(' '), /补充剂.*剂量/)
})

test('点缀不计种数但保留实食克数，未知深色比例不填零，原料与成餐值不重复计入', () => {
  const garnish = { ...milk, role: 'garnish', id: 'leaf', amount: 100,
    profile: { ...milk.profile, groups: { vegetables: 5, darkVegetables: null } } }
  const n = scoreNutrition(meal({ items: [garnish] }))
  assert.equal(n.average.count, 0)
  assert.equal(n.average.vegetables, 5)
  assert.equal(n.average.darkVegetables, null)
  assert.equal(scoreNutrition(meal({ items: [milk], energy: 150 })).ok, false)
})

test('连续七日明细核对全部八项和六组满分，不依赖教学汇总', () => {
  const data = {
    energy: 1950, protein: 80, qualityProtein: 30, fat: 55, carbs: 260,
    saturatedFat: 10, linoleic: 9, ala: 1.5, fiber: 26, sodium: 1800, addedSugar: 10,
    oil: 25, transFat: 0.5, grains: 250, wholeGrains: 80, tubers: 60, vegetables: 320,
    darkVegetables: 200, fruit: 210, milk: 300, soy: 20, nuts: 10, fish: 50, eggs: 45, meat: 50,
    vitaminA: 800, vitaminD: 15, vitaminK: 100, folate: 450, vitaminB12: 3, vitaminE: 16,
    vitaminB1: 1.5, vitaminB2: 1.5, niacin: 16, vitaminB6: 1.5, vitaminC: 110, calcium: 820,
    phosphorus: 800, potassium: 2200, magnesium: 350, iron: 15, zinc: 13, copper: 1, iodine: 140, selenium: 65
  }
  const n = scoreNutrition(week(i => [{ ...data, foodIds: Array.from({ length: 12 }, (_, j) => `食物${i * 3 + j}`) }]))
  close(n.scores.nutrition, 35)
  assert.deepEqual(Object.values(n.parts).map(([low]) => low), [5, 5, 4, 3, 5, 5, 4, 4])
})
