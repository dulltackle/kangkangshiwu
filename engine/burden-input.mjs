const costKinds = ['ingredient', 'loss', 'energy', 'supply', 'supplement', 'transport', 'delivery', 'equipment', 'takeout', 'other']
const difficulties = ['oil', 'scrub', 'soak', 'disassemble']

export const zones = {counter: 1, sink: 1, stove: 2, inside: 2, floor: 3, hood: 3}
export const coefficients = {active: 1, watch: 0.8, intermittent: 0.4, auto: 0.1, free: 0}

const nonnegative = n => Number.isFinite(n) && n >= 0

export function validate(plan) {
  const errors = []
  const fail = (path, reason) => errors.push({path, reason})
  function amounts(item, path, keys) {
    for (const k of keys) if (item[k] != null && !nonnegative(item[k])) fail(path + '.' + k, '用量、金额或时长须为非负数')
  }
  function flags(values, path, length) {
    if (values == null) return
    if (!Array.isArray(values) || values.length > length || values.some((v, i) =>
      v != null && typeof v !== 'boolean' && !(length === 4 && (i === 0 || i === 3) && Number.isInteger(v) && v >= 0))) {
      fail(path, '按条目填写是否满足，阶段和介入也可填次数')
    }
  }
  function burden(row, path) {
    if (row == null) return
    flags(row.operation, path + '.operation', 4)
    flags(row.decision, path + '.decision', 3)
    amounts(row, path, ['weightedMin'])
    if (row.time && row.weightedMin != null) fail(path + '.weightedMin', '计时与折算值只能取一种')
    for (const [i, line] of (row.time ?? []).entries()) {
      const key = `${path}.time[${i}]`
      amounts(line, key, ['start', 'minutes', 'extraMin'])
      if (!Object.hasOwn(coefficients, line.kind)) fail(key + '.kind', '请选择标准的五类时间')
      if (line.extraMin != null && line.extraMin > line.minutes) fail(key + '.extraMin', '额外路程不能超过全程')
    }
    for (const [i, line] of (row.costs ?? []).entries()) {
      const key = `${path}.costs[${i}]`
      amounts(line, key, ['yuan', 'price', 'amount', 'grossG', 'stockG', 'purchasedG', 'uses', 'lifetimeUses'])
      if (!costKinds.includes(line.kind)) fail(key + '.kind', '费用类别无法识别')
      if (line.lifetimeUses === 0) fail(key + '.lifetimeUses', '设备寿命内总使用次数须为正数')
      if (line.stockG > line.purchasedG) fail(key + '.stockG', '可用库存不能超过采购量')
      if (line.kind === 'ingredient' && line.unit != null && !['元/kg', '元/斤'].includes(line.unit)) {
        fail(key + '.unit', '毛重按克计，单价请用元/kg 或元/斤')
      }
    }
    const wash = row.wash
    if (wash?.difficulty?.some(d => !difficulties.includes(d))) fail(path + '.wash.difficulty', '请选择标准的四类难度')
    if (wash?.areas?.some(a => !Object.hasOwn(zones, a))) fail(path + '.wash.areas', '环境区域无法识别')
  }

  for (const [path, evidence] of Object.entries(plan.evidence ?? {})) {
    if (!path.includes('.burden.') || evidence?.unit == null) continue
    const field = path.split('.').at(-1)
    const units = ['minutes', 'start', 'weightedMin', 'activeMin', 'autoMin', 'extraMin'].includes(field)
      ? ['min', '分钟'] : ['yuan', 'ingredientYuan', 'otherYuan'].includes(field)
        ? ['元', 'CNY'] : ['grossG', 'stockG', 'purchasedG'].includes(field) ? ['g', '克'] : null
    if (units && !units.includes(evidence.unit)) fail(path, '证据单位须为' + units.join('或'))
  }
  const row = plan.summary?.burden
  if (row) {
    const path = 'summary.burden'
    if (plan.origin !== 'game' || plan.scope !== 'week' || plan.batches || plan.procurement ||
        plan.days?.some(d => d.meals?.some(m => m.burden))) fail(path, '教学周汇总与实际记录或明细不能混用')
    amounts(row, path, ['activeMin', 'autoMin', 'ingredientYuan', 'otherYuan', 'washCount', 'difficulty', 'areas'])
    for (const [key, max] of Object.entries({operation: 4, procurement: 3, decision: 3})) {
      if (row[key] != null && (!nonnegative(row[key]) || row[key] > max)) fail(path + '.' + key, '超出便利子项范围')
    }
    return errors
  }
  if (plan.scope === 'meal' && (!Number.isFinite(plan.share) || plan.share <= 0 || plan.share > 1)) {
    fail('share', '份额须大于 0 且不超过 1')
  }
  flags(plan.procurement, 'procurement', 3)
  for (const [id, batch] of Object.entries(plan.batches ?? {})) {
    if (!Number.isFinite(batch.eatenPortions) || batch.eatenPortions <= 0) fail(`batches.${id}.eatenPortions`, '实吃份数须为正数')
    burden(batch.burden, `batches.${id}.burden`)
  }
  const eaten = new Map()
  for (const [i, day] of (plan.days ?? []).entries()) {
    for (const [j, meal] of (day?.meals ?? []).entries()) {
      const path = `days[${i}].meals[${j}]`
      burden(meal.burden, path + '.burden')
      const id = meal.batchId
      if ((id != null || meal.portions != null) && (!Number.isFinite(meal.portions) || meal.portions <= 0)) {
        fail(path + '.portions', '份数须为正数')
      }
      if (id == null) continue
      if (!Object.hasOwn(plan.batches ?? {}, id)) fail(path + '.batchId', '找不到对应批次')
      else {
        eaten.set(id, (eaten.get(id) ?? 0) + meal.portions)
        if (eaten.get(id) > plan.batches[id].eatenPortions) fail(path + '.portions', '本期份数超过批次实吃份数')
      }
    }
  }
  return errors
}
