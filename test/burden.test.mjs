import test from 'node:test'
import assert from 'node:assert/strict'
import {scoreBurden, timeScore, costScore} from '../engine/burden.mjs'

test('日均分钟与元各按第 5.1 节节点线性插值，分别封顶和保底', () => {
  assert.deepEqual([0, 5, 7.5, 10, 12, 15, 17.5, 20, 25, 30, 37.5, 45, 60].map(timeScore),
    [15, 15, 14.75, 14.5, 14.3, 14, 13.75, 13.5, 10.75, 8, 4, 0, 0])
  assert.deepEqual([0, 10, 12.5, 15, 17.5, 20, 25, 30, 35, 40, 45, 50, 60].map(costScore),
    [20, 20, 19, 18, 16.5, 15, 12.5, 10, 7.5, 5, 2.5, 0, 0])
})

function single(burden, extras = {}) {
  return {scope: 'meal', share: 1 / 3, days: [{meals: [{id: 'lunch', slot: 'lunch', portions: 1, burden}]}], ...extras}
}

const active = minutes => ({kind: 'active', minutes})

test('未知等待后顺接的动手段可能与固定起点重叠', () => {
  const time = [{kind: 'auto', minutes: null}, active(5), {...active(5), start: 5}]
  const [low, high] = scoreBurden(single({time})).parts.time
  assert.equal(low, 0)
  assert.ok(high >= 13.85 && high <= 14)
})

test('费用和时段有未知证据时，保留其余已核实的支出与用时下界', () => {
  const costs = [{kind: 'ingredient', grossG: 100, price: 30}, {kind: 'other', yuan: 5}]
  const evidence = {
    'days[0].meals[0].burden.costs[0].price': {kind: 'unknown'},
    'days[0].meals[0].burden.time[1].minutes': {kind: 'unknown'}
  }
  const result = scoreBurden(single({costs, time: [active(4), active(10)]}, {evidence}), 'both')
  assert.equal(result.metrics.costYuan, null)
  assert.deepEqual(result.scores.cost, [0, 18])
  assert.equal(result.metrics.activeMin, null)
  assert.deepEqual(result.parts.time, [0, 14.06])
})

test('动手 3 分钟另等自动 40 分钟，折算 7 分钟，用等效 21 分钟查时间分', () => {
  const result = scoreBurden(single({time: [active(3), {kind: 'auto', minutes: 40}]}))
  assert.equal(result.metrics.activeMin, 3)
  assert.equal(result.metrics.longestMin, 3)
  assert.equal(result.metrics.weightedMin, 7)
  assert.deepEqual(result.parts.time, [12.95, 12.95])
})

test('并行区间逐段取最高系数，主动操作也不能重复累加', () => {
  const time = [
    {kind: 'auto', minutes: 10}, {...active(2), start: 1}, {...active(1), start: 1},
  ]
  assert.equal(scoreBurden(single({time})).metrics.weightedMin, 2.8)
  time.push({kind: 'watch', start: 2, minutes: 3}, {kind: 'intermittent', start: 3, minutes: 5},
    {kind: 'free', start: 8, minutes: 15})
  const result = scoreBurden(single({time}))
  assert.equal(result.metrics.activeMin, 2)
  assert.ok(Math.abs(result.metrics.weightedMin - 5.1) < 1e-10)
  assert.ok(result.trace.some(row => row.minutes === 3 && row.coefficient === 0.4))
})

const rice = {
  weightedMin: 4, costs: [{kind: 'ingredient', yuan: 5}],
  operation: [true, true, true, false], decision: [true, true, false],
  wash: {items: ['内胆', '内胆', '锅盖', '一套餐具'], difficulty: ['oil', 'oil'], areas: []}
}
const procurement = [true, true, true]

test('原文焖饭每份成本和折算分钟除以份额，共用内胆只洗一次，油膜只扣一类', () => {
  const result = scoreBurden(single(rice, {procurement}))
  assert.equal(result.metrics.costYuan, 5)
  assert.equal(result.metrics.activeMin, null)
  assert.equal(result.metrics.washCount, 3)
  assert.deepEqual(result.parts.time, [14.3, 14.3])
  assert.deepEqual(result.scores, {convenience: [22.3, 22.3], cost: [18, 18], cleaning: [10, 10]})
})

const rotation = {
  activeMin: 10, autoMin: 20, ingredientYuan: 13, otherYuan: 2,
  operation: 3, procurement: 3, decision: 2, washCount: 3, difficulty: 1, areas: 0
}
const example = {scope: 'week', origin: 'game', summary: {burden: rotation}}

test('周轮换从原始日均统计量独立重算，涨价与变慢均不改变等待和其他支出', () => {
  for (const [scenario, yuan, minutes, convenience, cost] of [
    ['base', 15, 12, 22.3, 18], ['price', 17.6, 12, 22.3, 16.44],
    ['slow', 15, 14, 22.1, 18], ['both', 17.6, 14, 22.1, 16.44]
  ]) {
    const result = scoreBurden(example, scenario)
    assert.ok(Math.abs(result.metrics.costYuan - yuan) < 1e-10)
    assert.equal(result.metrics.weightedMin, minutes)
    assert.equal(result.metrics.longestMin, null)
    assert.deepEqual(result.scores.convenience, [convenience, convenience])
    assert.deepEqual(result.scores.cleaning, [10, 10])
    for (const value of result.scores.cost) assert.ok(Math.abs(value - cost) < 1e-10)
  }
  assert.equal(scoreBurden(example).metrics.monthlyYuan, 450)
})

test('按实际消耗计价，扣掉可用库存，排除重复损耗和外购原料，设备按次数摊销', () => {
  const costs = [
    {kind: 'ingredient', purchasedG: 1000, stockG: 750, price: 3, unit: '元/斤'},
    {kind: 'ingredient', grossG: 200, price: 10, unit: '元/kg'},
    {kind: 'loss', yuan: 0.3, included: true},
    {kind: 'loss', yuan: 0.5}, {kind: 'energy', amount: 2, price: 0.5},
    {kind: 'supply', yuan: 1}, {kind: 'supplement', yuan: 1},
    {kind: 'equipment', price: 300, lifetimeUses: 300, uses: 1},
    {kind: 'takeout', yuan: 12}, {kind: 'ingredient', yuan: 5, included: true},
    {kind: 'delivery', yuan: 2}
  ]
  const plan = single({costs, time: []})
  const result = scoreBurden(plan)
  assert.equal(result.metrics.costYuan, 22)
  assert.equal(result.metrics.takeoutYuan, 12)
  assert.ok(result.trace.some(row => row.yuan === 1.5 && row.grossG === 250))
  assert.equal(scoreBurden(plan, 'price').metrics.costYuan, 22.8)
  assert.equal(scoreBurden(plan, 'takeout').metrics.costYuan, 24.4)
})

test('共享配送及采购按比例分摊，顺路只记额外时间，专程记全程', () => {
  const allocation = {a: 0.75, b: 0.25}
  const burden = {
    costs: [{kind: 'delivery', yuan: 4, allocation}],
    time: [{kind: 'active', minutes: 20, extraMin: 4, allocation}, active(5)]
  }
  const a = scoreBurden(single(burden, {id: 'a'}))
  const b = scoreBurden(single(burden, {id: 'b'}))
  assert.equal(a.metrics.costYuan, 3)
  assert.equal(b.metrics.costYuan, 1)
  assert.equal(a.metrics.activeMin, 8)
  assert.equal(b.metrics.activeMin, 6)
  allocation.b = 0.75
  const invalid = scoreBurden(single(burden, {id: 'a'}))
  assert.equal(invalid.ok, false)
  assert.ok(invalid.errors.some(e => e.path.endsWith('allocation') && e.reason.includes('100%')))
})

const noWash = {items: [], difficulty: [], areas: []}
const noExtra = {costs: [], time: [], wash: noWash}

function week(meals, batches = {}) {
  return {scope: 'week', procurement, batches, days: Array.from({length: 7}, (_, i) => ({
    date: '2026-10-0' + (i + 1), meals: meals[i] ?? []
  }))}
}

test('一批实吃四份，本周只摊三份，另计复热，最长一次按整批主动分钟报告', () => {
  const batch = {
    eatenPortions: 4, burden: {
      costs: [{kind: 'ingredient', yuan: 20}],
      time: [active(9), {kind: 'auto', minutes: 10}, {...active(3), task: 'pack'}],
      wash: {items: ['锅', '盖', '铲', '刀', '板', '盆'], difficulty: ['oil'], areas: ['stove']},
      operation: [3, false, true, 1], decision: [true, false, true]
    }
  }
  const meals = [1, 2, 3].map(i => [{
    id: 'm' + i, slot: 'lunch', batchId: 'b', portions: 1, burden: {
      ...noExtra, time: [{kind: 'free', minutes: 30, task: 'thaw'}, {...active(1), task: 'reheat'}],
      operation: [1, true, true, 0]
    }
  }])
  const result = scoreBurden(week(meals, {b: batch}))
  assert.equal(result.metrics.costYuan, 15 / 7)
  assert.equal(result.metrics.activeMin, 12 / 7)
  assert.equal(result.metrics.weightedMin, 12.75 / 7)
  assert.equal(result.metrics.longestMin, 12)
  assert.equal(result.metrics.washCount, 1.5)
  assert.deepEqual(result.parts.operation, [2, 2])
  assert.deepEqual(result.parts.decision, [2, 2])
  assert.deepEqual(result.parts.procurement, [3, 3])
  assert.deepEqual(result.scores.cleaning, [11.5, 11.5])
})

test('变慢只放大去重后的主动分钟，清洗计时改变便利，不改变清洗分', () => {
  const time = [{kind: 'auto', minutes: 10}, {...active(2), start: 1}, {...active(1), start: 2, task: 'wash'}]
  const wash = {
    items: ['锅', '铲'], difficulty: ['oil', 'oil', 'scrub', 'soak', 'disassemble'],
    areas: ['counter', 'sink', 'stove', 'inside', 'floor', 'hood']
  }
  const plan = single({time, wash})
  const base = scoreBurden(plan)
  const slow = scoreBurden(plan, 'slow')
  assert.equal(slow.metrics.activeMin, 2.4)
  assert.equal(slow.metrics.weightedMin, 3.2)
  assert.equal(base.metrics.washMin, 1)
  assert.equal(base.metrics.withinMinute, true)
  assert.equal(slow.metrics.withinMinute, false)
  assert.deepEqual(base.scores.cleaning, [5, 5])
  assert.deepEqual(slow.scores.cleaning, [5, 5])
})

test('加餐清洗归玩家指定的相邻正餐，逐餐评分后平均，采购只评一次', () => {
  const a = {id: 'a', slot: 'lunch', burden: {
    ...noExtra, operation: [false, true, false, false], decision: [true, false, false],
    wash: {...noWash, items: ['锅', '盖', '碗', '餐具', '刀', '板', '盆']}
  }}
  const b = {id: 'b', slot: 'dinner', burden: {
    ...noExtra, operation: [true, true, true, true], decision: [true, true, true]
  }}
  const snack = {id: 'cup', slot: 'drink', washTo: 'a', burden: {
    costs: [{kind: 'ingredient', yuan: 7}], time: [{...active(2), task: 'wash'}],
    wash: {...noWash, items: ['杯', '盖', '勺']}
  }}
  const result = scoreBurden(week([[a, snack, b]]))
  assert.equal(result.metrics.costYuan, 1)
  assert.equal(result.metrics.washCount, 5)
  assert.equal(result.metrics.withinMinute, false)
  assert.deepEqual(result.parts.operation, [2.5, 2.5])
  assert.deepEqual(result.parts.decision, [2, 2])
  assert.deepEqual(result.parts.quantity, [2.5, 2.5])
  assert.deepEqual(scoreBurden(week([[a, {...snack, washTo: 'b'}, b]])).parts.quantity, [2, 2])
  assert.equal(scoreBurden(week([[snack, b, a]])).ok, false)
  const missing = scoreBurden(week([[a, {...snack, washTo: null}, b]]))
  assert.ok(missing.pending.some(line => line.includes('相邻正餐')))
})

test('无效输入准确指向原字段，防止负值、除零、重复分摊和错误单位进入评分', () => {
  const batch = {eatenPortions: 1, burden: noExtra}
  const batched = (portions, eatenPortions) => week([[{batchId: 'b', portions, burden: noExtra}]],
    {b: {...batch, eatenPortions}})
  const bill = line => single({costs: [line]})
  for (const [plan, field] of [
    [single({time: [active(-1)]}), 'minutes'],
    [single({time: [{kind: 'other', minutes: 1}]}), 'kind'],
    [single(noExtra, {share: 0}), 'share'],
    [batched(0, 1), 'portions'], [batched(1, 0), 'eatenPortions'], [batched(2, 1), 'portions'],
    [bill({kind: 'equipment', price: 300, lifetimeUses: 0, uses: 1}), 'lifetimeUses'],
    [bill({kind: 'energy', amount: -1, price: 3}), 'amount'],
    [bill({kind: 'ingredient', price: 3, unit: '元/升', grossG: 500}), 'unit'],
    [bill({kind: 'ingredient', price: 3, unit: '元/kg', purchasedG: 10, stockG: 15}), 'stockG'],
    [single({wash: {...noWash, difficulty: ['scrape']}}), 'difficulty'],
    [single({operation: [0, true, 5, 0]}), 'operation'],
    [{...example, origin: 'personal'}, 'summary.burden'],
    [{...example, days: single(noExtra).days}, 'summary.burden'],
    [{...example, summary: {burden: {...rotation, activeMin: -1}}}, 'activeMin']
  ]) {
    const result = scoreBurden(plan)
    assert.equal(result.ok, false, field)
    assert.ok(result.errors.some(e => e.path.endsWith(field) && e.reason), field)
  }
})

test('缺日和缺测保留区间，已知费用和分钟仍约束最高分，不把未知值当零', () => {
  const partial = single({
    costs: [{kind: 'ingredient', yuan: 5}, {kind: 'delivery', yuan: null}],
    time: [active(5), active(null)],
    operation: [3, null, true, 2], decision: [true, true, true]
  }, {procurement})
  const a = scoreBurden(partial)
  assert.equal(a.metrics.costYuan, null)
  assert.equal(a.metrics.weightedMin, null)
  assert.deepEqual(a.scores.cost, [0, 18])
  assert.deepEqual(a.parts.time, [0, 14])
  assert.deepEqual(a.parts.operation, [2, 3])
  assert.deepEqual(a.scores.convenience, [8, 23])
  assert.deepEqual(a.scores.cleaning, [0, 12])
  assert.ok(a.pending.length)
  const plan = week([[{burden: {...noExtra, costs: [{kind: 'ingredient', yuan: 105}], time: [active(70)]}}]])
  plan.days[2].meals = null
  const b = scoreBurden(plan)
  assert.equal(b.metrics.monthlyYuan, null)
  assert.equal(b.metrics.longestMin, null)
  assert.deepEqual(b.scores.cost, [0, 18])
  assert.deepEqual(b.parts.time, [0, 14.5])
  assert.deepEqual(b.scores.cleaning, [0, 12])
  assert.ok(b.pending.some(s => s.includes('2026-10-03')))
  const c = scoreBurden(single({}))
  assert.deepEqual(c.scores, {cost: [0, 20], convenience: [0, 25], cleaning: [0, 12]})
})

test('只给折算分钟时，变慢后的上下界分别用全主动和全等待，不捏造计时', () => {
  const result = scoreBurden(single(rice, {procurement}), 'slow')
  assert.equal(result.metrics.weightedMin, null)
  assert.equal(result.metrics.activeMin, null)
  assert.deepEqual(result.parts.time, [14.06, 14.3])
  assert.ok(result.pending.some(s => s.includes('主动')))
})

test('缺测教学汇总仍保留已知数据，换算明细能回查系数、曲线、单位、证据和对应条款', () => {
  const summary = {burden: {...rotation, activeMin: null, ingredientYuan: null, procurement: null}}
  const partial = scoreBurden({...example, summary})
  assert.deepEqual(partial.parts.procurement, [0, 3])
  assert.deepEqual(partial.parts.time, [0, 15])
  assert.deepEqual(partial.scores.cost, [0, 20])
  assert.equal(partial.metrics.monthlyYuan, null)
  const evidence = {'days[0].meals[0].burden.costs[0].yuan': {kind: 'measured', unit: '元', source: '当日小票'}}
  const result = scoreBurden(single(rice, {procurement, evidence}))
  assert.ok(result.trace.some(r => r.section === '8' && r.share === 1 / 3 && r.yuan === 15 && r.minutes === 12))
  assert.ok(result.trace.some(r => r.section === '5.1' && r.costNodes && r.timeNodes && r.formula))
  assert.ok(result.trace.some(r => r.section === '5.2' && r.procurement))
  assert.ok(result.trace.some(r => r.evidence?.['days[0].meals[0].burden.costs[0].yuan']?.source === '当日小票'))
})

test('洗具已知而未单独计时，仍可算清洗分，无法断言能在一分钟内洗完', () => {
  const result = scoreBurden(single({...rice, weightedMin: undefined, time: [active(4)]}, {procurement}))
  assert.deepEqual(result.scores.cleaning, [10, 10])
  assert.equal(result.metrics.washMin, null)
  assert.equal(result.metrics.withinMinute, null)
  assert.equal(scoreBurden(single(noExtra)).metrics.withinMinute, true)
})

test('缺少用量或共享采购金额时仍须核验分配比例，不接受冲突的证据单位', () => {
  const invalid = scoreBurden(single({costs: [{kind: 'delivery', yuan: null, allocation: {a: 0.5}}]}, {id: 'a'}))
  assert.equal(invalid.ok, false)
  const mixed = scoreBurden(single({time: [active(3)]}, {
    evidence: {'days[0].meals[0].burden.time[0].minutes': {kind: 'measured', unit: '小时'}}
  }))
  assert.equal(mixed.ok, false)
  assert.ok(mixed.errors.some(e => e.path.includes('minutes')))
})
