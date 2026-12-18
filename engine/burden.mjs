import {validate, zones, coefficients} from './burden-input.mjs'

const timeNodes = [[5, 15], [10, 14.5], [15, 14], [20, 13.5], [30, 8], [45, 0]]
const costNodes = [[10, 20], [15, 18], [20, 15], [30, 10], [40, 5], [50, 0]]

function interpolate(value, nodes) {
  if (value <= nodes[0][0]) return nodes[0][1]
  for (let i = 1; i < nodes.length; i++) {
    const [a, p] = nodes[i - 1]
    const [b, q] = nodes[i]
    if (value <= b) return p + (q - p) * (value - a) / (b - a)
  }
  return 0
}

export const timeScore = minutes => interpolate(minutes, timeNodes)
export const costScore = yuan => interpolate(yuan, costNodes)

const exact = value => [value, value]
const known = (value, max) => value == null ? [0, max] : exact(value)

function recorded(row, path, evidence) {
  if (!evidence) return row
  const result = {...row}
  for (const key of Object.keys(row)) {
    if (evidence[path + '.' + key]?.kind === 'unknown') result[key] = null
  }
  return result
}

function allocation({allocation}, path, {id, errors}) {
  if (allocation == null) return 1
  const shares = Object.values(allocation)
  if (!Object.hasOwn(allocation, id) || shares.some(x => !Number.isFinite(x) || x < 0) ||
      Math.abs(shares.reduce((sum, x) => sum + x, 0) - 1) > 1e-10) {
    errors.push({path: path + '.allocation', reason: '采购须含本方案，各份额非负且合计 100%'})
    return 0
  }
  return allocation[id]
}

function timing(time, path, ctx) {
  const {trace} = ctx
  let cursor = 0, unknown = false, uncertainStart = false, floating = 0
  const spans = time.map((raw, i) => {
    const line = recorded(raw, `${path}.time[${i}]`, ctx.evidence)
    const {kind} = line
    const duration = raw.extraMin != null ? line.extraMin : line.minutes
    if (duration == null && kind !== 'free') unknown = true
    const minutes = (duration ?? 0) * allocation(line, `${path}.time[${i}]`, ctx)
    const coefficient = coefficients[kind]
    if (line.start === null || uncertainStart && line.start == null) {
      unknown = uncertainStart = true
      const weighted = minutes * coefficient * (kind === 'active' ? ctx.factors.slow : 1)
      floating = line.start === null ? Math.max(floating, weighted) : floating + weighted
      return null
    }
    if (duration == null) uncertainStart = true
    const start = line.start ?? cursor
    const end = start + minutes
    cursor = Math.max(end, cursor)
    return {start, end, wash: line.task === 'wash', coefficient}
  }).filter(Boolean)
  const cuts = [...new Set(spans.flatMap(s => [s.start, s.end]))].sort((a, b) => a - b)
  let activeMin = 0, washMin = 0, tenths = 0
  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1], end = cuts[i]
    const current = spans.filter(s => s.start <= start && s.end >= end)
    if (!current.length) continue
    const coefficient = Math.max(...current.map(s => s.coefficient))
    const minutes = end - start
    const factor = coefficient === 1 ? ctx.factors.slow : 1
    trace.push({section: '5.1', path, start, minutes, coefficient, factor})
    if (coefficient === 1) activeMin += minutes * factor
    if (current.some(s => s.wash)) washMin += minutes * factor
    tenths += minutes * (coefficient * 10) * factor
  }
  if (unknown) return {minTime: Math.max(floating, tenths / 10)}
  return {activeMin, washMin, weightedMin: tenths / 10, longestMin: activeMin, minTime: tenths / 10}
}

function checks(flags, count) {
  const passed = flags?.filter(Boolean).length ?? 0
  return [passed, count - (flags?.filter(value => value === false).length ?? 0)]
}

const add = (...ranges) => [0, 1].map(i => ranges.reduce((sum, range) => sum + range[i], 0))
const unique = values => values ? new Set(values).size : null
const quantity = count => Math.max(0, 5 - Math.max(0, count - 2))

function washParts({washCount, difficulty, areas}) {
  return {
    quantity: washCount == null ? [0, 5] : exact(quantity(washCount)),
    difficulty: difficulty == null ? [0, 4] : exact(Math.max(0, 4 - difficulty)),
    areas: areas == null ? [0, 3] : exact(Math.max(0, 3 - areas))
  }
}

function summary(row, factors) {
  const activeMin = row.activeMin == null ? null : row.activeMin * factors.slow
  const minTime = (activeMin ?? 0) + (row.autoMin ?? 0) * coefficients.auto
  const minCost = (row.ingredientYuan ?? 0) * factors.price + (row.otherYuan ?? 0)
  const metrics = {
    activeMin, minTime, minCost, longestMin: null, washMin: null, withinMinute: null,
    weightedMin: activeMin == null || row.autoMin == null ? null : minTime,
    washCount: row.washCount ?? null, takeoutYuan: 0,
    costYuan: row.ingredientYuan == null || row.otherYuan == null ? null : minCost
  }
  const parts = {
    operation: known(row.operation, 4), procurement: known(row.procurement, 3),
    decision: known(row.decision, 3), ...washParts(row)
  }
  return {metrics, parts}
}

function expense(costs, path, ctx) {
  const {factors, trace} = ctx
  let unknown = costs == null
  let otherYuan = 0, ingredientYuan = 0, takeoutYuan = 0, unsplitYuan = 0
  for (const [i, raw] of (costs ?? []).entries()) {
    const line = recorded(raw, `${path}.costs[${i}]`, ctx.evidence)
    const {kind, price} = line
    let {grossG, yuan} = line
    if (line.included) yuan = 0
    else if (kind === 'equipment') yuan = (price ?? NaN) / line.lifetimeUses * (line.uses ?? NaN)
    else if (kind === 'energy' && yuan == null) yuan = (price ?? NaN) * (line.amount ?? NaN)
    else if (kind === 'ingredient' && yuan == null) {
      grossG ??= (line.purchasedG ?? NaN) - (line.stockG ?? NaN)
      yuan = grossG * (price ?? NaN) / (line.unit === '元/斤' ? 500 : 1000)
    }
    const share = allocation(line, `${path}.costs[${i}]`, ctx)
    if (!Number.isFinite(yuan)) {
      unknown = true
      ctx.pending.push(`${path}.costs[${i}] 费用待核实`)
      continue
    }
    yuan *= share
    if (kind === 'ingredient' || kind === 'loss') ingredientYuan += yuan
    else if (kind === 'takeout') takeoutYuan += yuan
    else if (line.unsplit) unsplitYuan += yuan
    else otherYuan += yuan
    trace.push({section: '5.1', line, grossG, yuan})
  }
  takeoutYuan *= factors.takeout
  const knownYuan = otherYuan + ingredientYuan * factors.price + takeoutYuan
  const minCost = knownYuan + unsplitYuan
  const maxCost = unknown ? null : knownYuan + unsplitYuan * factors.price
  if (unsplitYuan > 0 && factors.price > 1) ctx.pending.push(path + ' 涨价情景需拆分食材费用')
  return {minCost, maxCost, costYuan: minCost === maxCost ? minCost : null, takeoutYuan}
}

function mealChecks(entries, key, count) {
  const rows = entries.map(e => e.burden[key]).filter(Boolean)
  const flags = Array.from({length: count}, (_, i) => {
    const values = rows.map(row => row[i])
    if (values.includes(false)) return false
    const counts = values.filter(Number.isFinite)
    const limit = i === 0 ? 3 : 1
    if (counts.reduce((a, b) => a + b, 0) > limit) return false
    return values.length && values.every(x => x != null) ? true : null
  })
  return checks(flags, count)
}

function contribution(burden, path, fraction, ctx) {
  burden = recorded(burden, path, ctx.evidence)
  const times = burden.time ? timing(burden.time, path, ctx) :
    {weightedMin: burden.weightedMin, minTime: burden.weightedMin ?? 0}
  times.maxTime = times.weightedMin
  if (!burden.time && burden.weightedMin > 0 && ctx.factors.slow > 1) {
    times.maxTime = burden.weightedMin * ctx.factors.slow
    times.weightedMin = null
    ctx.pending.push(path + ' 变慢情景需拆分主动与等待分钟')
  }
  const values = {
    ...times, ...expense(burden.costs, path, ctx), washCount: unique(burden.wash?.items),
    difficulty: unique(burden.wash?.difficulty), areas: unique(burden.wash?.areas?.map(area => zones[area]))
  }
  values.minWash = values.washMin ?? 0
  if (values.washCount !== 0 && !burden.time?.some(s => s.task === 'wash')) values.washMin = null
  ctx.trace.push({section: '5.1', path, fraction, values, burden})
  return {burden, fraction, values}
}

function total(entries, key, divisor = 1) {
  if (!divisor) return null
  let sum = 0
  for (const {values, fraction} of entries) {
    if (values[key] == null) return null
    sum += values[key] * fraction
  }
  return sum / divisor
}

function records(plan, ctx) {
  const days = plan.scope === 'week' ? 7 : 1
  const all = [], rows = []
  let missing = false
  for (let i = 0; i < days; i++) {
    const day = plan.days?.[i]
    if (!day?.meals) {
      missing = true
      ctx.pending.push((day?.date ?? `第 ${i + 1} 天`) + ' 负担记录待核实')
      all.push({values: {minCost: 0, minTime: 0}, fraction: 1})
      continue
    }
    for (const [j, meal] of day.meals.entries()) {
      const path = `days[${i}].meals[${j}]`
      const entries = [contribution(meal.burden ?? {}, path + '.burden', 1, ctx)]
      if (meal.batchId != null) {
        const batch = plan.batches[meal.batchId]
        entries.push(contribution(batch.burden ?? {}, `batches.${meal.batchId}.burden`, meal.portions / batch.eatenPortions, ctx))
      }
      all.push(...entries)
      const main = !['snack', 'drink', 'supplement'].includes(meal.slot)
      rows.push({day: i, meal, main, path, entries, wash: [...entries]})
    }
  }
  for (const [i, row] of rows.entries()) {
    if (row.main) continue
    const neighbors = [rows.slice(0, i).findLast(r => r.main), rows.slice(i + 1).find(r => r.main)].filter(Boolean)
    if (row.meal.washTo == null) {
      ctx.pending.push(row.path + ' 请指定清洗归属的相邻正餐')
      for (const n of neighbors) n.uncertain = true
      continue
    }
    const target = neighbors.find(r => r.meal.id === row.meal.washTo)
    if (target) target.wash.push(...row.entries)
    else ctx.errors.push({path: row.path + '.washTo', reason: '清洗须归入相邻正餐'})
  }
  const meals = rows.filter(r => r.main).map(({meal, entries, wash, uncertain}) => {
    const assigned = uncertain ? {} : {
      washCount: total(wash, 'washCount'), difficulty: total(wash, 'difficulty'), areas: total(wash, 'areas')
    }
    const parts = {
      washMin: uncertain ? null : total(wash, 'washMin'), minWash: total(wash, 'minWash'),
      operation: mealChecks(entries, 'operation', 4), decision: mealChecks(entries, 'decision', 3),
      ...washParts(assigned)
    }
    ctx.trace.push({section: '6', meal: meal.id, ...assigned, parts})
    return parts
  })

  const metrics = {
    activeMin: total(all, 'activeMin', days), weightedMin: total(all, 'weightedMin', days),
    longestMin: !all.length || all.some(e => e.values.longestMin == null) ? null : Math.max(...all.map(e => e.values.longestMin)),
    minCost: total(all, 'minCost', days), maxCost: total(all, 'maxCost', days),
    minTime: total(all, 'minTime', days), maxTime: total(all, 'maxTime', days),
    costYuan: total(all, 'costYuan', days), takeoutYuan: total(all, 'takeoutYuan', days),
    washCount: total(all, 'washCount', meals.length),
    washMin: total(all, 'washMin', meals.length),
    withinMinute: meals.some(m => m.minWash > 1) ? false : missing || !meals.length || meals.some(m => m.washMin == null) ? null : true
  }
  const parts = {procurement: checks(plan.procurement, 3)}
  const limits = {operation: 4, decision: 3, quantity: 5, difficulty: 4, areas: 3}
  for (const [key, max] of Object.entries(limits)) {
    parts[key] = missing || !meals.length ? [0, max] : add(...meals.map(m => m[key])).map(sum => sum / meals.length)
  }
  const daily = Array.from({length: days}, (_, i) => {
    if (!plan.days?.[i]?.meals) return null
    const dayRows = rows.filter(row => row.day === i)
    const entries = dayRows.flatMap(row => row.entries)
    const mains = dayRows.filter(row => row.main)
    return {
      costYuan: total(entries, 'costYuan'), activeMin: total(entries, 'activeMin'),
      weightedMin: total(entries, 'weightedMin'),
      washCount: mains.some(row => row.uncertain) ? null : total(mains.flatMap(row => row.wash), 'washCount')
    }
  })
  return {metrics, parts, daily}
}

export function scoreBurden(plan, scenario = 'base') {
  const trace = [], pending = [], errors = validate(plan)
  if (errors.length) return {ok: false, errors}
  const factors = {
    takeout: scenario === 'takeout' ? 1.2 : 1,
    price: scenario === 'price' || scenario === 'both' ? 1.2 : 1,
    slow: scenario === 'slow' || scenario === 'both' ? 1.2 : 1
  }
  const row = plan.summary?.burden
  const {metrics, parts, daily = []} = row ? summary(recorded(row, 'summary.burden', plan.evidence), factors) :
    records(plan, {trace, pending, errors, factors, id: plan.id, evidence: plan.evidence})
  if (errors.length) return {ok: false, errors}
  const share = plan.scope === 'week' ? 1 : plan.share
  if (plan.scope === 'week') metrics.monthlyYuan = metrics.costYuan == null ? null : metrics.costYuan * 30
  parts.time = metrics.weightedMin == null ?
    [metrics.maxTime == null ? 0 : timeScore(metrics.maxTime / share), timeScore(metrics.minTime / share)] :
    exact(timeScore(metrics.weightedMin / share))
  if (metrics.costYuan == null) pending.push('实际费用待核实')
  const names = {time: '折算时间', operation: '操作', decision: '决策', procurement: '采购储存', quantity: '洗具数量', areas: '环境', difficulty: '清洗难度'}
  for (const [key, [lo, hi]] of Object.entries(parts)) if (lo !== hi) pending.push(names[key] + '待核实')
  const scores = {
    convenience: add(parts.time, parts.operation, parts.decision, parts.procurement),
    cost: metrics.costYuan == null ?
      [metrics.maxCost == null ? 0 : costScore(metrics.maxCost / share), costScore(metrics.minCost / share)] :
      exact(costScore(metrics.costYuan / share)),
    cleaning: add(parts.quantity, parts.difficulty, parts.areas),
  }
  const minutes = metrics.weightedMin == null ? null : metrics.weightedMin / share
  const yuan = metrics.costYuan == null ? null : metrics.costYuan / share
  trace.push({
    section: plan.scope === 'meal' ? '8' : '5.1', share, minutes, yuan,
    formula: plan.scope === 'meal' ? '实际折算分钟、金额分别除以计划份额' : '周折算分钟、金额分别除以 7'
  }, {
    section: '5.1', scenario, factors, summary: row, evidence: plan.evidence,
    timeNodes: timeNodes.map(n => [...n]), costNodes: costNodes.map(n => [...n]),
    formula: '日均分钟或元 x 在节点 (a,p)、(b,q) 间得 p＋(q－p)×(x－a)÷(b－a)，两端封顶、保底'
  }, {
    section: '5.2', procurement: plan.procurement ?? row?.procurement,
    formula: '操作与决策按正餐平均，采购储存评一次'
  }, {
    section: '6', formula: '每餐数量分为 max(0, 5－max(0, 件数－2))，难度与区域分分别从 4、3 起扣到 0，再按正餐平均'
  })
  return {ok: true, metrics, parts, daily, trace, scores, pending}
}
