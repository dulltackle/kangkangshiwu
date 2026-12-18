import test from 'node:test'
import assert from 'node:assert/strict'
import { comparePlans } from '../engine/compare.mjs'
import { rotation, improved } from '../examples/week.mjs'
import { riceMeal } from '../examples/meal.mjs'

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} ≠ ${expected}`)
}

test('只缺配送费和自动等待时长，不涉及食材或动手的情景分差确定为零', () => {
  const plan = structuredClone(riceMeal)
  const burden = plan.days[0].meals[0].burden
  delete burden.weightedMin
  burden.time = [{ kind: 'auto', minutes: null }]
  burden.costs = [{ kind: 'delivery', yuan: null }]
  const result = comparePlans([plan])
  for (const scenario of ['price', 'slow', 'both']) {
    assert.deepEqual(result[scenario].deltas[0].total, [0, 0])
  }
})

test('例二三种不利情景独立核算，保留原版、分差和执行风险', () => {
  const original = structuredClone(rotation)
  const result = comparePlans([original])
  assert.equal(result.ok, true)
  assert.deepEqual(original, rotation)
  assert.equal(result.base.results[0].displayTotal, '90.15')
  for (const [scenario, cost, active, weighted, score, difference] of [
    ['price', 17.60, 10, 12, '88.59', -1.56],
    ['slow', 15, 12, 14, '89.95', -0.20],
    ['both', 17.60, 12, 14, '88.39', -1.76]
  ]) {
    const [row] = result[scenario].results
    assert.equal(row.id, 'rotation')
    assert.equal(row.displayTotal, score)
    close(row.metrics.costYuan, cost)
    assert.equal(row.metrics.activeMin, active)
    assert.equal(row.metrics.weightedMin, weighted)
    const [change] = result[scenario].deltas
    close(change.total[0], difference)
    close(change.total[1], difference)
    assert.deepEqual(change.grade, ['A', 'B'])
  }
  for (const risk of ['季节', '品牌', '冷冻空间', '浪费', '失败', '漏计清洗']) {
    assert.match(result.risks.join(' '), new RegExp(risk))
  }
})

test('例二改良版复算费用、时间、清洗和缺口，区间交叠只列诊断，假设体验单独试算', () => {
  const revision = structuredClone(improved)
  const baseline = comparePlans([rotation, revision])
  assert.equal(baseline.trial, null)
  const { base, trial } = comparePlans([rotation, revision], { trialExperience: 6.2 })
  assert.deepEqual(revision, improved)
  assert.deepEqual(base, baseline.base)
  const [, revised] = base.results
  assert.equal(revised.displayTotal, '84.20～92.20')
  assert.equal(revised.status, 'pending')
  assert.equal(revised.grade, null)
  const [pair] = base.pairs
  assert.equal(pair.outcome, 'overlap')
  assert.match(pair.reason, /区间重叠.*无法判优/)
  const { delta } = pair
  assert.equal(delta.costYuan, 1.5)
  assert.equal(delta.activeMin, 2)
  assert.equal(delta.weightedMin, 2)
  assert.equal(delta.longestMin, null)
  assert.equal(delta.washCount, 0)
  assert.match(delta.gaps[0].join(' '), /纤维/)
  assert.deepEqual(delta.gaps[1], [])
  close(delta.total[0], -5.95)
  close(delta.total[1], 2.05)
  assert.equal(trial.experience, 6.2)
  close(trial.total[0], 90.4)
  close(trial.delta[0], 0.25)
  assert.match(trial.reason, /试算.*实测/)
})

function variant(id, burden = {}, experience = {}) {
  const plan = structuredClone(rotation)
  plan.id = id
  Object.assign(plan.summary.burden, burden)
  Object.assign(plan.summary.experience, experience)
  return plan
}

test('终章两案按真实分差重排，变慢时并列，保留五维互有取舍的候选', () => {
  const fast = variant('fast', { ingredientYuan: 13.4, activeMin: 8 })
  const dominated = variant('worse', { ingredientYuan: 15 })
  const { base, slow, both } = comparePlans([rotation, fast, dominated, improved])
  assert.deepEqual(base.results.map(row => row.rank), [1, 2, 3, null])
  assert.equal(base.results[1].displayTotal, '90.11')
  const [group] = base.groups
  assert.deepEqual(group.frontier, ['rotation', 'fast'])
  assert.deepEqual(group.winners.total, ['rotation'])
  assert.deepEqual(group.winners.active, ['fast'])
  assert.deepEqual(group.winners.cost, ['rotation'])
  assert.deepEqual(group.winners.nutrition, ['rotation', 'fast', 'worse'])
  assert.equal(base.pairs[0].winner, 'rotation')
  close(base.pairs[0].delta.total[0], -0.04)
  assert.deepEqual(slow.results.map(row => row.rank), [1, 1, 3, null])
  assert.deepEqual(slow.groups[0].winners.total, ['rotation', 'fast'])
  assert.equal(slow.pairs[0].outcome, 'tie')
  assert.deepEqual(slow.deltas[1].rank, [2, 1])
  assert.deepEqual(both.groups[0].winners.total, ['rotation'])
})

test('最好吃按口味均值，最易清洗按清洗分，完全并列都保留，否决者不参与', () => {
  const excellent = variant('tasty', { washCount: 2, difficulty: 4 }, { taste: 9, comfort: 6, acceptance: 6 })
  const twin = { ...excellent, id: 'twin' }
  const banned = variant('banned', { activeMin: 1 }, { taste: 10, safety: { status: 'reject' } })
  const { groups: [group], results, pairs } = comparePlans([rotation, excellent, twin, banned]).base
  assert.deepEqual(group.winners.taste, ['tasty', 'twin'])
  assert.deepEqual(group.winners.cleaning, ['rotation'])
  assert.deepEqual(group.winners.active, ['rotation', 'tasty', 'twin'])
  assert.deepEqual(group.frontier, ['rotation'])
  assert.equal(results[3].rank, null)
  assert.equal(pairs[2].outcome, 'diagnostic')
})

test('批量榜只比较储存复热安全已过的候选，依次比每份主动分钟、复热口味和清洗', () => {
  function batch(id, activeMin, portions, reheatTaste, washCount, status = 'pass') {
    return { ...variant(id, { activeMin, washCount }), batchReview: { safety: { status }, portions, reheatTaste } }
  }
  const plans = [
    batch('risk', 1, 7, 10, 2, 'reject'), batch('unknown', 2, 7, 10, 2, 'pending'),
    batch('slow', 6, 7, 10, 2), batch('bland', 5, 7, 7, 2),
    batch('dirty', 5, 7, 8, 4), batch('good', 10, 14, 8, 3), batch('twin', 5, 7, 8, 3)
  ]
  const { base, slow } = comparePlans(plans)
  assert.deepEqual(base.groups[0].winners.batch, ['good', 'twin'])
  assert.equal(base.results[5].batch.activePerPortion, 5)
  assert.equal(slow.results[5].batch.activePerPortion, 6)
  assert.match(base.results[0].batch.reason, /储存.*复热.*未通过/)
  assert.match(base.results[1].batch.reason, /待核实/)
})

test('按目标、周期、餐次、份额和证据分榜，混合证据列入预估，配菜只列贡献', () => {
  const dinner = structuredClone(riceMeal)
  dinner.id = 'dinner'
  dinner.days[0].meals[0].slot = 'dinner'
  const side = structuredClone(riceMeal)
  side.id = 'side'
  side.days[0].meals[0].complete = false
  const measured = { ...rotation, id: 'measured', evidence: { time: { kind: 'measured' } } }
  const mixed = { ...measured, id: 'mixed', evidence: { ...measured.evidence, price: { kind: 'estimated' } } }
  const { base } = comparePlans([
    riceMeal, dinner, { ...riceMeal, id: 'large', share: 0.5 },
    { ...riceMeal, id: 'goal', targetKcal: 2150 }, rotation, measured, mixed, side
  ])
  assert.equal(base.results[0].displayTotal, '72.26～92.26')
  assert.deepEqual(base.groups.map(group => group.ids), [
    ['rice'], ['dinner'], ['large'], ['goal'], ['rotation', 'mixed'], ['measured']
  ])
  for (const [other, reason] of [
    ['dinner', /餐次/], ['large', /份额/], ['goal', /目标/], ['rotation', /周期/],
    ['side', /完整一餐/]
  ]) {
    const pair = base.pairs.find(p => p.ids[1] === other)
    assert.equal(pair.outcome, 'incomparable')
    assert.equal(pair.delta, null)
    assert.match(pair.reason, reason)
  }
  assert.match(base.pairs.find(p => p.ids.join() === 'rotation,measured').reason, /证据/)
  assert.deepEqual(base.groups[4].winners.total, ['rotation', 'mixed'])
  assert.equal(base.results[7].total, null)
})

test('例一仅知总价与折算时间，食材涨价与操作变慢保留可行区间', () => {
  const { base, price, slow, both } = comparePlans([riceMeal])
  assert.equal(base.results[0].metrics.costYuan, 5)
  assert.equal(price.results[0].metrics.costYuan, null)
  assert.equal(price.results[0].metrics.minCost, 5)
  assert.equal(price.results[0].metrics.maxCost, 6)
  assert.deepEqual(price.results[0].scores.cost, [16.2, 18])
  assert.equal(price.results[0].displayTotal, '70.46～92.26')
  assert.equal(slow.results[0].displayTotal, '72.02～92.26')
  assert.equal(both.results[0].displayTotal, '70.22～92.26')
  assert.match(both.results[0].pending.join(' '), /拆分食材/)
  close(both.deltas[0].total[0], -2.04)
  close(both.deltas[0].total[1], 0)
})

test('不可拆的外购餐价单列情景，不与食材、配送费一起放大', () => {
  const lunch = structuredClone(riceMeal)
  lunch.days[0].meals[0].burden.costs = [
    { kind: 'takeout', yuan: 4 }, { kind: 'ingredient', yuan: 2 }, { kind: 'delivery', yuan: 1 }
  ]
  const { price, both, takeout } = comparePlans([lunch])
  close(price.results[0].metrics.costYuan, 7.4)
  close(both.results[0].metrics.costYuan, 7.4)
  close(takeout.results[0].metrics.costYuan, 7.8)
  close(takeout.deltas[0].total[0], -1.2)
  assert.equal(takeout.results[0].metrics.weightedMin, 4)
})

test('只在题设误差范围足以逆转时标记接近，给出复测项，不把压力情景视为计时误差', () => {
  const fast = variant('fast', { ingredientYuan: 13.4, activeMin: 8 })
  const original = structuredClone(rotation)
  original.uncertainty = { base: { weightedMin: { range: [11, 12.3], label: '切菜' } } }
  assert.equal(comparePlans([original, fast]).base.pairs[0].outcome, 'winner')
  original.uncertainty.base.weightedMin.range[1] = 12.5
  const { base, price } = comparePlans([original, fast])
  assert.equal(base.pairs[0].outcome, 'close')
  assert.match(base.pairs[0].reason, /接近.*复测.*切菜/)
  assert.equal(price.pairs[0].outcome, 'winner')
  fast.uncertainty = { base: { costYuan: { range: [15.2, 15.4], label: '采购单价' } } }
  const [pair] = comparePlans([rotation, fast]).base.pairs
  assert.equal(pair.outcome, 'close')
  assert.match(pair.reason, /采购单价/)
})

test('同一缺口先确认补足，再比改动项数和新增主动分钟，平手全留并提醒复验', () => {
  function replacement(id, minutes, changes, fiber = 25) {
    const plan = variant(id, { activeMin: minutes })
    plan.changes = changes
    plan.summary.nutrition.fiber = fiber
    plan.summary.experience = { safety: { status: 'pass' } }
    return plan
  }
  const plans = [
    rotation, replacement('miss', 10, ['添菜'], 22),
    replacement('many', 10, ['换主食', '改做法']), replacement('slow', 13, ['煮豆']),
    replacement('swap', 11, ['杂豆替精米']), replacement('other', 11, ['替换为全谷物'])
  ]
  const { base } = comparePlans(plans, { repair: { part: 'fiber', target: 3 } })
  assert.deepEqual(base.repairs.map(row => row.id), ['swap', 'other'])
  const [suggestion] = base.repairs
  assert.deepEqual(suggestion.changes, ['杂豆替精米'])
  assert.equal(suggestion.delta.activeMin, 1)
  assert.match(suggestion.reason, /待验证.*试吃/)
  assert.equal(base.results[4].grade, null)
})

test('无效方案、分母、复热口味、误差范围和试算均退回原字段', () => {
  for (const [plans, options, path] of [
    [[], {}, 'plans'],
    [[rotation, rotation], {}, 'plans[1].id'],
    [[rotation, { ...riceMeal, share: 0 }], {}, 'plans[1].share'],
    [[{ ...rotation, batchReview: { portions: 0 } }], {}, 'plans[0].batchReview.portions'],
    [[{ ...rotation, batchReview: { reheatTaste: 11 } }], {}, 'plans[0].batchReview.reheatTaste'],
    [[{ ...rotation, uncertainty: { base: { costYuan: { range: [16, 17] } } } }], {}, 'plans[0].uncertainty.base.costYuan'],
    [[rotation], { trialExperience: 6.2 }, 'trialExperience'],
    [[rotation, riceMeal], { trialExperience: 6.2 }, 'trialExperience'],
    [[rotation, improved], { trialExperience: 8.1 }, 'trialExperience'],
    [[rotation, improved], { repair: { part: 'fiber', target: -1 } }, 'repair']
  ]) {
    const result = comparePlans(plans, options)
    assert.equal(result.ok, false, path)
    assert.ok(result.errors.some(error => error.path === path && error.reason), path)
  }
})

test('个人改味后未试吃保持未知，单独试算不把原版口味或假设写回，已否决优先于区间重叠', () => {
  const original = structuredClone(riceMeal)
  original.origin = 'personal'
  original.review = { status: 'pass' }
  original.versions.rice = {
    safety: { status: 'pass' }, observedDays: 7, eatenCount: 3,
    tastings: [{ taste: 8, comfort: 8, acceptance: 7 }]
  }
  const revised = structuredClone(original)
  revised.id = 'reheat'
  revised.days[0].meals[0].versionId = 'reheat'
  revised.versions.reheat = { safety: { status: 'pass' }, tastings: [] }
  const saved = structuredClone(revised)
  const { base, trial } = comparePlans([original, revised], { trialExperience: 6.2 })
  assert.deepEqual(revised, saved)
  assert.deepEqual(base.results[1].scores.experience, [0, 8])
  assert.equal(base.results[1].status, 'pending')
  close(trial.total[0], 78.46)
  close(trial.total[1], 90.46)
  revised.versions.reheat.safety.status = 'reject'
  const [pair] = comparePlans([original, revised]).base.pairs
  assert.equal(pair.outcome, 'diagnostic')
  assert.match(pair.reason, /淘汰/)
})
