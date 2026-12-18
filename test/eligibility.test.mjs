import test from 'node:test'
import assert from 'node:assert/strict'
import { assessEligibility } from '../engine/eligibility.mjs'

const pass = { status: 'pass' }
const meal = versionId => ({ versionId })
const rice = version => ({
  scope: 'meal', origin: 'personal', days: [{ meals: [meal('rice')] }],
  versions: { rice: { safety: pass, ...version } }
})

test('已确认未熟即使未试吃也淘汰，保留体验诊断区间', () => {
  const safety = { status: 'reject', reasons: ['未熟'] }
  const result = assessEligibility(rice({ safety }), pass)
  assert.equal(result.status, 'reject')
  assert.match(result.reasons.join(), /未熟/)
  assert.deepEqual(result.scores.experience, [0, 8])
})

test('安全未核清时先补储存、解冻、复热依据，暂缓试吃', () => {
  const safety = { status: 'pending', reasons: ['储存、解冻、复热过程不明'] }
  const result = assessEligibility(rice({ safety }), pass)
  assert.equal(result.status, 'pending')
  assert.match(result.pending.join(), /储存、解冻、复热/)
  assert.match(result.pending.join(), /暂缓试吃/)
})

test('整周已确认的严重风险优先于安全未知和未试吃', () => {
  const week = { ...rice({ safety: null }), scope: 'week' }
  const risk = { status: 'reject', reasons: ['已确认长期重复超上限'] }
  const result = assessEligibility(week, risk)
  assert.equal(result.status, 'reject')
  assert.match(result.reasons[0], /长期重复超上限/)
  assert.match(result.pending.join(), /食品安全/)
})

test('未试吃保留三项未知，实测口味恰为 6 只通过口味门槛', () => {
  const untasted = assessEligibility(rice({}), pass)
  assert.equal(untasted.status, 'pending')
  for (const label of ['口味', '饱腹舒适', '长期接受']) {
    assert.match(untasted.pending.join(), new RegExp(label))
  }
  const tried = assessEligibility(rice({ tastings: [{ taste: 6 }] }), pass)
  assert.equal(tried.status, 'pass')
  assert.deepEqual(tried.scores.experience, [2.4, 6.4])
})

test('两款必吃版口味 9、5 即使同频均值 7 仍淘汰，风险待查不掩盖否决', () => {
  const week = {
    scope: 'week', origin: 'personal',
    days: [{ meals: [meal('fresh'), meal('reheated')] }],
    versions: {
      fresh: { safety: pass, tastings: [{ taste: 9 }] },
      reheated: { safety: pass, tastings: [{ taste: 5 }] }
    }
  }
  const result = assessEligibility(week, { status: 'pending', clearance: '补充剂量' })
  assert.equal(result.status, 'reject')
  assert.match(result.reasons[0], /reheated.*5/)
  assert.match(result.pending.join(), /补充剂量/)
  assert.equal(result.taste, 7)
})

test('同版口味 5、7 按均值 6 通过，最低 5 单列提醒，未到 6 淘汰', () => {
  const sample = taste => assessEligibility(rice({ tastings: [{ taste: 5 }, { taste }] }), pass)
  const result = sample(7)
  assert.equal(result.status, 'pass')
  assert.equal(result.versions.rice.taste, 6)
  assert.equal(result.versions.rice.minimumTaste, 5)
  assert.match(result.warnings.join(), /最低.*5/)
  assert.equal(sample(6.99).status, 'reject')
})

test('观察满 7 天且同版实吃 3 次，8、8、7 得 6.20，少一天或一次仅长期接受未知', () => {
  const observed = (observedDays, eatenCount) => assessEligibility(rice({
    observedDays, eatenCount, tastings: [{ taste: 8, comfort: 8, acceptance: 7 }]
  }), pass)
  assert.deepEqual(observed(7, 3).scores.experience, [6.2, 6.2])
  for (const result of [observed(6, 3), observed(7, 2)]) {
    assert.deepEqual(result.scores.experience, [4.8, 6.8])
    assert.equal(result.versions.rice.acceptance, null)
    assert.match(result.pending.join(), /7 天.*3 次/)
  }
})

test('同版跨月试吃按自然日含首尾计算，记录乱序仍计入 7 天', () => {
  const tastings = [
    { date: '2024-03-01', taste: 8, comfort: 7, acceptance: 7 },
    { date: '2024-02-24', taste: 6, comfort: 9 },
    { date: '2024-02-27', taste: 7 }
  ]
  const result = assessEligibility(rice({ tastings }), pass)
  assert.equal(result.versions.rice.observedDays, 7)
  assert.equal(result.versions.rice.eatenCount, 3)
  assert.equal(result.versions.rice.minimumTaste, 6)
  assert.deepEqual(result.scores.experience, [5.8, 5.8])
})

test('按实际吃的次数汇总，改复热方式的新版不能沿用原版口味', () => {
  const week = {
    ...rice({ tastings: [{ taste: 9, comfort: 7 }] }), scope: 'week',
    days: [{ meals: [meal('rice'), meal('rice'), { ...meal('new'), portions: 2 }] }]
  }
  week.versions.new = { safety: pass }
  const before = assessEligibility(week, pass)
  assert.equal(before.status, 'pending')
  assert.equal(before.versions.new.taste, null)
  assert.equal(before.taste, null)
  week.versions.new.tastings = [{ taste: 6, comfort: 4 }]
  const after = assessEligibility(week, pass)
  assert.equal(after.status, 'pass')
  assert.equal(after.taste, 8)
  assert.deepEqual(after.scores.experience, [4.4, 6.4])
  assert.match(after.trace.at(-1).formula, /0.4.*口味.*0.2.*饱腹.*0.2.*长期/)
})

test('有据估算不能代替本人实测，保留证据来源、观察天数和未知项', () => {
  const plan = rice({ observedDays: 7, eatenCount: 3, tastings: [{ taste: 9, comfort: 0, acceptance: 8 }] })
  plan.evidence = {
    'versions.rice.tastings[0].taste': { kind: 'estimated', source: '同伴评分', basis: '同桌记录' },
    'versions.rice.tastings[0].acceptance': { kind: 'unknown' }
  }
  const result = assessEligibility(plan, pass)
  assert.equal(result.status, 'pending')
  assert.deepEqual(result.scores.experience, [0, 6])
  assert.equal(result.versions.rice.observedDays, 7)
  assert.deepEqual(result.evidence, plan.evidence)
})

test('逐字段退回越界实测分，即使长期观察未满，0 和 10 仍有效', () => {
  const bad = assessEligibility(rice({ tastings: [{ taste: -1, comfort: 10.1, acceptance: Infinity }] }), pass)
  assert.equal(bad.ok, false)
  assert.deepEqual(bad.errors.map(e => e.path), [
    'versions.rice.tastings[0].taste', 'versions.rice.tastings[0].comfort', 'versions.rice.tastings[0].acceptance'
  ])
  const zero = assessEligibility(rice({ tastings: [{ taste: 0, comfort: 10 }] }), pass)
  assert.equal(zero.status, 'reject')
  assert.deepEqual(zero.scores.experience, [2, 4])
})

test('个人方案退回来自教学的版本或单次试吃', () => {
  const tasting = { taste: 10, comfort: 10, acceptance: 10 }
  for (const version of [
    { origin: 'game', tastings: [tasting] },
    { tastings: [{ ...tasting, origin: 'game' }] }
  ]) {
    const result = assessEligibility(rice(version), pass)
    assert.equal(result.ok, false)
    assert.match(result.errors[0].reason, /教学.*个人/)
  }
})

const rotation = {
  scope: 'week', origin: 'game',
  summary: { experience: { safety: pass, tasteGate: pass, taste: 8, comfort: 8, acceptance: 7 } }
}

test('原文周轮换按题给汇总得 6.20，一般偏差需改良，未核实风险待验证', () => {
  const risk = { status: 'pass', needsImprovement: true, reasons: ['补纤维、钙，减钠'] }
  const result = assessEligibility(rotation, risk)
  assert.deepEqual(result.scores.experience, [6.2, 6.2])
  assert.equal(result.status, 'pass')
  assert.equal(result.taste, 8)
  assert.equal(result.needsImprovement, true)
  assert.equal(assessEligibility(rotation, { status: 'pending' }).status, 'pending')
})

test('教学汇总拒绝挪给个人、叠加明细或填入越界分', () => {
  const personal = { ...rotation, origin: 'personal' }
  const mixed = { ...rotation, days: rice({}).days, versions: rice({}).versions }
  const invalid = { ...rotation, summary: { experience: { ...rotation.summary.experience, taste: 11 } } }
  for (const plan of [personal, mixed, invalid]) {
    const result = assessEligibility(plan, pass)
    assert.equal(result.ok, false)
    assert.match(result.errors[0].path, /summary.experience/)
  }
})

test('原文改良周未试吃时仅列诊断区间，不能从汇总高分推定每版口味通过', () => {
  const assess = experience => assessEligibility({ ...rotation, summary: { experience } }, pass)
  const improved = assess({ safety: pass })
  assert.equal(improved.status, 'pending')
  assert.deepEqual(improved.scores.experience, [0, 8])
  assert.match(improved.pending.join(), /口味未知/)
  assert.equal(assess({ safety: pass, taste: 9 }).status, 'pending')
  assert.equal(assess({ safety: pass, taste: 5, tasteGate: pass }).status, 'reject')
})

test('缺日、无餐或缺新版记录时不补零、不借旧版体验，已确认否决仍保留', () => {
  const week = { ...rice({ tastings: [{ taste: 5 }] }), scope: 'week' }
  week.days.push({ meals: null })
  assert.equal(assessEligibility(week, pass).status, 'reject')
  for (const meals of [null, [], [meal('new')], [{}]]) {
    const result = assessEligibility({ ...week, days: [{ meals }] }, pass)
    assert.equal(result.status, 'pending')
    assert.equal(result.taste, null)
    assert.deepEqual(result.scores.experience, [0, 8])
  }
})

test('周内可选餐参与实吃平均，单独评分时仍须通过口味门槛', () => {
  const plan = rice({ required: false, tastings: [{ taste: 5 }] })
  assert.equal(assessEligibility(plan, pass).status, 'reject')
  plan.scope = 'week'
  plan.days[0].meals.push(meal('main'))
  plan.versions.main = { safety: pass, required: true, tastings: [{ taste: 9 }] }
  const result = assessEligibility(plan, pass)
  assert.equal(result.status, 'pass')
  assert.equal(result.taste, 7)
})

test('无效自然日、负观察天数或非整数次数不能证明长期接受', () => {
  for (const version of [
    { observedDays: -1 }, { eatenCount: 2.9 },
    { tastings: [{ date: '2026-02-29' }] }
  ]) {
    const result = assessEligibility(rice(version), pass)
    assert.equal(result.ok, false)
    assert.match(result.errors[0].path, /versions.rice/)
  }
})

test('能追溯安全与营养复核依据、试吃原始值和观察期', () => {
  const safety = { status: 'pass', reasons: ['已核储存和复热条件'] }
  const tastings = [{ taste: 9, comfort: 8, date: '2026-01-06' }]
  const risk = { status: 'pass', reasons: ['未发现本餐明显风险'] }
  const result = assessEligibility(rice({ safety, tastings }), risk)
  const trace = JSON.stringify(result.trace)
  assert.match(trace, /已核储存和复热条件/)
  assert.match(trace, /未发现本餐明显风险/)
  assert.match(trace, /2026-01-06/)
  assert.equal(result.versions.rice.observedDays, 1)
})

test('按日期推算观察期时，后来吃够 3 次不能追认第 1 天的长期接受度', () => {
  const tastings = [
    { date: '2026-02-01', taste: 8, acceptance: 10 },
    { date: '2026-02-04', taste: 8 },
    { date: '2026-02-07', taste: 8, acceptance: 6 }
  ]
  assert.equal(assessEligibility(rice({ tastings }), pass).versions.rice.acceptance, 6)
})

test('试吃分对应证据标为教学来源时，不能进入个人体验', () => {
  const plan = rice({ tastings: [{ taste: 8 }] })
  plan.evidence = { 'versions.rice.tastings[0].taste': { origin: 'game', kind: 'measured' } }
  const result = assessEligibility(plan, pass)
  assert.equal(result.ok, false)
  assert.match(result.errors[0].reason, /教学.*个人/)
})
