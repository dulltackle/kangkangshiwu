import { costScore, timeScore } from './burden.mjs'
import { scoreMeal } from './meal.mjs'
import { scoreWeek } from './week.mjs'

const difference = (before, after) => [after[0] - before[1], after[1] - before[0]]

function changes(before, after) {
  if (!before.total || !after.total) return null
  const metrics = {}
  for (const key of ['costYuan', 'activeMin', 'weightedMin', 'longestMin', 'washCount']) {
    const a = before.metrics[key], b = after.metrics[key]
    metrics[key] = a == null || b == null ? null : b - a
  }
  return {
    ...metrics, gaps: [before.gaps, after.gaps],
    total: difference(before.total, after.total),
    rank: [before.rank, after.rank], grade: [before.grade, after.grade]
  }
}

function scenarioChanges(before, after, scenario) {
  const delta = changes(before, after)
  if (!delta) return null
  const records = before.burden.trace.filter(row => row.burden)
  const incomplete = before.burden.daily.includes(null)
  const affected = line => !line.included && (scenario === 'takeout'
    ? line.kind === 'takeout' : line.unsplit || ['ingredient', 'loss'].includes(line.kind))
  const price = incomplete || !records.length || records.some(({ burden }) =>
    !burden.costs || burden.costs.some(affected))
  const slow = incomplete || !records.length || records.some(({ burden }) =>
    !burden.time || burden.time.some(line => line.kind === 'active'))
  const cost = price && scenario !== 'slow' ? difference(before.scores.cost, after.scores.cost) : [0, 0]
  const time = slow && (scenario === 'slow' || scenario === 'both')
    ? difference(before.parts.burden.time, after.parts.burden.time) : [0, 0]
  delta.total = [cost[0] + time[0], Math.min(0, cost[1] + time[1])]
  return delta
}

function mismatch(a, b) {
  if (a.contributionOnly || b.contributionOnly) return '请先组合成完整一餐再比较。'
  if (a.scope !== b.scope) return '周期不同，单餐与整周分榜。'
  if (a.targetKcal !== b.targetKcal || a.goal !== b.goal) return '目标不同，不能同榜比较。'
  if (a.slot !== b.slot) return '请选择相同餐次。'
  if (a.share !== b.share) return '请锁定相同计划份额。'
  if (a.origin !== b.origin) return '教学与个人记录分开比较。'
  if (a.evidenceLevel !== b.evidenceLevel) return '证据水平不同，实测与预估分榜。'
}

const measurement = {
  costYuan: { label: '价格', curve: costScore },
  weightedMin: { label: '折算计时', curve: timeScore }
}

function extreme(row, endpoint, retest) {
  let total = row.total[0]
  for (const [key, { curve, label }] of Object.entries(measurement)) {
    const reading = row.uncertainty?.[key]
    if (!reading) continue
    const share = row.share ?? 1
    const change = curve(reading.range[endpoint] / share) - curve(row.metrics[key] / share)
    if (change) retest.push(row.id + ' 的' + (reading.label ?? label))
    total += change
  }
  return total
}

function compare(a, b) {
  const reason = mismatch(a, b)
  if (reason) return { ids: [a.id, b.id], outcome: 'incomparable', delta: null, reason }
  const delta = changes(a, b)
  const pair = { ids: [a.id, b.id], delta }
  if (a.status === 'reject' || b.status === 'reject') {
    return { ...pair, outcome: 'diagnostic', reason: '有方案已淘汰，仅作诊断，不判优。' }
  }
  if (delta.total[0] <= 0 && delta.total[1] >= 0 && delta.total[0] !== delta.total[1]) {
    return { ...pair, outcome: 'overlap', reason: '区间重叠，无法判优，请先补全待核实项。' }
  }
  if (!a.rankable || !b.rankable) return { ...pair, outcome: 'diagnostic', reason: '仅供诊断，暂不入榜。' }
  if (!delta.total[0]) return { ...pair, outcome: 'tie', reason: '综合得分并列。' }
  const [leader, other] = delta.total[0] > 0 ? [b, a] : [a, b]
  const retest = []
  if (extreme(leader, 1, retest) < extreme(other, 0, retest)) {
    return { ...pair, outcome: 'close', reason: '得分接近，记录误差可逆转排序，请复测' + retest.join('、') + '。' }
  }
  return { ...pair, outcome: 'winner', winner: leader.id }
}

const ids = rows => rows.map(row => row.id)

function best(rows, value) {
  const maximum = Math.max(...rows.map(value))
  return rows.filter(row => value(row) === maximum)
}

function dominates(a, b) {
  const keys = Object.keys(a.scores)
  return keys.every(key => a.scores[key][0] >= b.scores[key][0]) &&
    keys.some(key => a.scores[key][0] > b.scores[key][0])
}

function assessBatch(plan, result) {
  const review = plan.batchReview
  if (!review) return null
  if (review.safety?.status === 'reject') return { reason: '储存或复热安全未通过。' }
  if (review.safety?.status !== 'pass') return { reason: '储存与复热安全待核实。' }
  const { reheatTaste, portions } = review
  if (reheatTaste == null || portions == null || result.metrics?.activeMin == null) {
    return { reason: '每份主动时间或复热口味待核实。' }
  }
  const activePerPortion = result.metrics.activeMin * (plan.scope === 'week' ? 7 : 1) / portions
  return { activePerPortion, reheatTaste }
}

function rank(rows) {
  const ranked = rows.filter(row => row.rankable)
  for (const row of ranked) row.rank = 1 + ranked.filter(other => other.total[0] > row.total[0]).length
  const batches = ranked.filter(row => row.batch && !row.batch.reason)
  const fastest = best(batches, row => -row.batch.activePerPortion)
  const tastiest = best(fastest, row => row.batch.reheatTaste)
  const winners = {
    batch: ids(best(tastiest, row => row.scores.cleaning[0])),
    total: ids(best(ranked, row => row.total[0])),
    taste: ids(best(ranked, row => row.taste)),
    cleaning: ids(best(ranked, row => row.scores.cleaning[0])),
    nutrition: ids(best(ranked, row => row.scores.nutrition[0])),
    active: ids(best(ranked.filter(row => row.metrics.activeMin != null), row => -row.metrics.activeMin)),
    cost: ids(best(ranked.filter(row => row.metrics.costYuan != null), row => -row.metrics.costYuan))
  }
  const frontier = ids(ranked.filter(row => !ranked.some(other => dominates(other, row))))
  return { ids: ids(rows), winners, frontier }
}

function chooseRepairs([original, ...candidates], repair) {
  if (!repair || original.contributionOnly || original.parts.nutrition[repair.part]?.[1] >= repair.target) return []
  const sufficient = candidates.filter(row =>
    !mismatch(original, row) && row.status !== 'reject' && row.changes?.length &&
    row.parts.nutrition[repair.part]?.[0] >= repair.target)
  const fewest = best(sufficient, row => -row.changes.length)
  const known = original.metrics.activeMin != null && fewest.every(row => row.metrics.activeMin != null)
  const choices = known ? best(fewest, row => -Math.max(0, row.metrics.activeMin - original.metrics.activeMin)) : fewest
  return choices.map(row => ({
    id: row.id, changes: row.changes, delta: changes(original, row),
    reason: (known ? '补足目标后按改动项数、增加的主动分钟筛选。' : '改动项数最少，主动时间待核实。') +
      (row.status === 'pending' ? '新版待验证，安全核实后再单独试吃。' : '')
  }))
}

function trial([original, revised], experience) {
  if (experience == null) return null
  const total = revised.total.map((points, i) => points - revised.scores.experience[i] + experience)
  return { experience, total, delta: difference(original.total, total), reason: '仅作试算，不作为实测或入榜依据。' }
}

function hasTakeout(plan) {
  const bought = item => item?.burden?.costs?.some(line => line.kind === 'takeout' && !line.included)
  return plan.days?.some(day => day?.meals?.some(meal => bought(meal) || bought(plan.batches?.[meal.batchId])))
}

const invalid = (path, reason) => ({ ok: false, errors: [{ path, reason }] })

function checkRow(row, batch, path, scenario) {
  if (!row.ok) {
    return { ok: false, errors: row.errors.map(error => ({ ...error, path: path + '.' + error.path })) }
  }
  if (batch?.portions != null && (!Number.isFinite(batch.portions) || batch.portions <= 0)) {
    return invalid(path + '.batchReview.portions', '批量实吃份数应为正数。')
  }
  const taste = batch?.reheatTaste
  if (taste != null && (!Number.isFinite(taste) || taste < 0 || taste > 10)) {
    return invalid(path + '.batchReview.reheatTaste', '复热口味应为 0～10 分。')
  }
  for (const [key, reading] of Object.entries(row.uncertainty ?? {})) {
    const value = row.metrics?.[key]
    const range = reading?.range
    if (!Object.hasOwn(measurement, key) || !Array.isArray(range) || range.length !== 2 ||
        !range.every(Number.isFinite) || range[0] < 0 || value == null || range[0] > value || range[1] < value) {
      return invalid(path + '.uncertainty.' + scenario + '.' + key, '请提供包含实际价格或折算时间的非负范围。')
    }
  }
}

export function comparePlans(plans, { trialExperience, repair } = {}) {
  if (!Array.isArray(plans) || !plans.length) return invalid('plans', '请提供至少一个方案。')
  const seen = new Set()
  for (const [i, plan] of plans.entries()) {
    if (!plan?.id || seen.has(plan.id)) return invalid(`plans[${i}].id`, '请提供不重复的方案标识。')
    seen.add(plan.id)
  }
  const comparison = {
    ok: true,
    risks: ['核对季节与品牌差价', '检查冷冻空间', '记录浪费、制作失败和漏计清洗']
  }
  for (const scenario of ['base', 'price', 'slow', 'both', 'takeout']) {
    if (scenario === 'takeout' && !plans.some(hasTakeout)) continue
    const results = plans.map(plan => {
      const score = plan.scope === 'meal' ? scoreMeal : scoreWeek
      return { ...score(plan, scenario), id: plan.id, goal: plan.goal, scope: plan.scope, rank: null,
        uncertainty: plan.uncertainty?.[scenario], changes: plan.changes }
    })
    for (const [i, row] of results.entries()) {
      const error = checkRow(row, plans[i].batchReview, `plans[${i}]`, scenario)
      if (error) return error
      row.batch = assessBatch(plans[i], row)
    }
    if (scenario === 'base') {
      const [original, revised] = results
      if (trialExperience != null && (!Number.isFinite(trialExperience) || trialExperience < 0 ||
          trialExperience > 8 || !revised || mismatch(original, revised))) {
        return invalid('trialExperience', '请选择两个同口径完整方案，试算体验应为 0～8 分。')
      }
      if (repair && (!original.parts?.nutrition[repair.part] || !Number.isFinite(repair.target) || repair.target <= 0)) {
        return invalid('repair', '请选择营养分项及其补足目标分数。')
      }
    }
    const buckets = []
    for (const row of results) {
      if (row.contributionOnly) continue
      const bucket = buckets.find(group => !mismatch(group[0], row))
      if (bucket) bucket.push(row)
      else buckets.push([row])
    }
    const groups = buckets.map(rank)
    const deltas = scenario === 'base' ? [] : results.map((row, i) => scenarioChanges(comparison.base.results[i], row, scenario))
    const pairs = results.flatMap((a, i) => results.slice(i + 1).map(b => compare(a, b)))
    comparison[scenario] = { results, deltas, pairs, groups, repairs: chooseRepairs(results, repair) }
  }
  comparison.trial = trial(comparison.base.results, trialExperience)
  return comparison
}
