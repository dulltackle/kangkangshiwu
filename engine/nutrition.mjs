import { vitamins, minerals, units, groups, references, equivalents } from './nutrition-reference.mjs'

const fixed = x => [x, x]
const amount = x => x == null ? [0, Infinity] : fixed(x)
const clamp = x => Math.max(0, Math.min(1, x))

const sum = (...pairs) => pairs.reduce(([a, b], [c, d]) => [a + c, b + d], fixed(0))
const times = (pair, factor) => factor == null ? amount(pair[1] === 0 ? 0 : null) : pair.map(x => x * factor)
const average = pairs => times(sum(...pairs), 1 / pairs.length)
const minimum = (a, b) => a.map((x, i) => Math.min(x, b[i]))
const fill = (pair, t) => pair.map(x => clamp(x / t))
const limit = ([low, high], t) => [high, low].map(x => clamp(2 - x / t))

const known = ([low, high]) => low === high ? low : null
const mapValues = (obj, fn) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v, k)]))
const factors = { protein: 4, carbs: 4, fat: 9, saturatedFat: 9, linoleic: 9, ala: 9, addedSugar: 4, n3: 9, n6: 9 }

const nonnegative = x => Number.isFinite(x) && x >= 0
const positive = x => nonnegative(x) && x > 0

const scoreLabels = {
  energy: '能量', fat: '脂肪', carbs: '可利用碳水', saturatedFat: '饱和脂肪', qualityProtein: '优质蛋白',
  linoleic: '亚油酸', ala: 'α-亚麻酸', oil: '烹调油', transFat: '反式脂肪', addedSugar: '添加糖',
  count: '食物种数', grains: '谷类', tubers: '薯类', fruit: '鲜果', vegetables: '蔬菜'
}

export function scoreNutrition(plan) {
  const weekly = plan.scope === 'week'
  const r = weekly ? 1 : plan.share
  const errors = []
  if (!positive(plan.targetKcal)) errors.push({ path: 'targetKcal', reason: '能量目标须为正' })
  if (!positive(r) || r > 1) errors.push({ path: 'share', reason: '计划份额须大于 0 且不超过 1' })
  if (plan.summary?.nutrition) return scoreSummary(plan, errors)
  const trace = [formulaTrace(plan, r)]
  const pending = []
  const days = Array.from({ length: weekly ? 7 : 1 }, (_, index) => plan.days?.[index] ?? {})
  const inputs = days.map((day, i) => day.meals?.map((meal, j) => {
    const path = `days[${i}].meals[${j}].nutrition`
    const input = withEvidence(meal.nutrition ?? {}, path, plan.evidence, errors)
    validate(input, path, errors)
    return input
  }))
  if (errors.length) return { ok: false, errors }
  const records = days.map(({ date }, index) => {
    const rows = inputs[index]?.map(input => collect(input, trace, pending))
    if (!rows) pending.push(`${date ?? '第 ' + (index + 1) + ' 天'} 缺少饮食记录`)
    const totals = mapValues({ ...units, ...groups }, (_, key) =>
      rows ? sum(...rows.map(row => row.totals[key])) : amount(null))
    const identity = rows ? distinct(rows) : { ids: new Set(), completeIds: false, count: amount(null) }
    totals.count = identity.count
    const fishMeals = rows ? sum(...rows.map(row => row.totals.fish.map(x => Number(x > 0)))) : amount(null)
    const intake = mapValues(totals, known)
    const anomalies = []
    const product = !weekly && ['drink', 'supplement'].includes(days[index].meals?.[0]?.slot)
    if (intake.energy === 0 && !product) {
      const reason = rows.length ? '能量为零，无法计算供能比' : '确认整日未进食，能量异常，无法计算供能比'
      anomalies.push(reason)
      const path = rows.length === 1 ? `days[${index}].meals[0].nutrition.energy` : `days[${index}].meals`
      if (weekly && rows.length === 0) pending.push(`${date ?? path} ${reason}`)
      else errors.push({ path, reason })
    }
    if (totals.sodium[0] > 2000) anomalies.push(`钠至少 ${totals.sodium[0]} mg，超过每日 2000 mg`)
    checkIntakes(totals, weekly, anomalies)
    const day = { date, intake, atLeast: mapValues(totals, pair => pair[0]), anomalies }
    Object.assign(day, scoreDay(key => totals[key], plan.targetKcal, r))
    ratioChecks(day.ratios, anomalies)
    if (totals.addedSugar[0] >= 25) anomalies.push(totals.addedSugar[0] > 50 ? '添加糖超过 50 g' : '添加糖达到或超过 25 g')
    if (totals.transFat[0] >= 2) anomalies.push('反式脂肪达到或超过 2 g')
    if (totals.oil[0] >= 30) anomalies.push('烹调油达到或超过 30 g')
    if (totals.salt[0] >= 5) anomalies.push('食盐达到或超过 5 g，核对总钠')
    if (intake.sodium === 2000) anomalies.push('钠达到每日 2000 mg')
    if (!product && day.parts.energy[1] < 5) anomalies.push('能量偏离计划目标超过 5%')
    return { totals, day, fishMeals, ...identity }
  })
  const daily = records.map(record => record.day)
  if (errors.length) return { ok: false, errors, daily }
  const means = mapValues({ ...units, ...groups }, (_, key) => average(records.map(row => row.totals[key])))
  const get = key => means[key]
  const dayMean = key => average(daily.map(row => row.parts[key]))
  const structure = weekly ? weekStructure(get, records) : { score: mealStructure(get, r) }
  const parts = {
    energy: dayMean('energy'), protein: dayMean('protein'), macros: dayMean('macros'), fiber: dayMean('fiber'),
    vitamins: microScore(vitamins, get, r), minerals: microScore(minerals, get, r),
    structure: structure.score, limits: dayMean('limits')
  }
  const scores = { nutrition: sum(...Object.values(parts)) }
  const risk = reviewRisk(plan, means, pending)
  const missing = Object.entries(scoreLabels).filter(([key]) => known(get(key)) == null).map(([, name]) => name)
  if (missing.length) pending.push('核实计分项 ' + missing.join('、'))
  return { ok: true, trace, structure, pending, parts, daily, scores, average: mapValues(means, known),
    risk, needsImprovement: risk.needsImprovement, gaps: gapsFor(get) }
}

function energyScore([low, high], target) {
  const score = x => 5 * clamp((0.30 * target - Math.abs(x - target)) / (0.25 * target))
  return [Math.min(score(low), score(high)), score(Math.min(high, Math.max(low, target)))]
}

function range([low, high], a, b) {
  const score = x => Math.min(1, x / a, Math.max(0, 2 - x / b))
  return [Math.min(score(low), score(high)), score(Math.min(high, Math.max(low, a)))]
}

function scoreDay(get, target, r) {
  const energy = get('energy')
  const ratios = mapValues(factors, (factor, name) => {
    if (energy[1] === 0) return amount(null)
    const [low, high] = times(get(name), 100 * factor)
    return [low / energy[1], high === 0 ? 0 : energy[0] ? high / energy[0] : Infinity]
  })
  const components = {
    protein: times(fill(get('protein'), 65 * r), 3),
    proteinRatio: range(ratios.protein, 10, 20),
    qualityProtein: fill(get('qualityProtein'), 65 * r / 3),
    fat: range(ratios.fat, 20, 30),
    carbs: range(ratios.carbs, 50, 65),
    saturatedFat: limit(ratios.saturatedFat, 10),
    linoleic: times(fill(ratios.linoleic, 4), 0.5),
    ala: times(fill(ratios.ala, 0.6), 0.5),
    sodium: limit(get('sodium'), 2000 * r),
    addedSugar: minimum(limit(get('addedSugar'), 25 * r), limit(ratios.addedSugar, 10)),
    oil: limit(get('oil'), 30 * r),
    transFat: limit(get('transFat'), 2 * r)
  }
  const parts = {
    energy: energyScore(energy, target * r),
    protein: sum(components.protein, components.proteinRatio, components.qualityProtein),
    macros: sum(components.fat, components.carbs, components.saturatedFat, components.linoleic, components.ala),
    fiber: times(fill(get('fiber'), 25 * r), 3),
    limits: sum(components.sodium, components.addedSugar, components.oil, components.transFat)
  }
  return { parts, components, ratios: mapValues(ratios, known) }
}

function microScore(targets, get, r) {
  const values = mapValues(targets, (target, key) => fill(get(key), target * r))
  return times(average(Object.values(values)), 5)
}

function mealStructure(get, r) {
  return sum(fill(get('count'), 12 * r), fill(sum(get('grains'), get('tubers')), 250 * r),
    fill(sum(get('vegetables'), get('fruit')), 500 * r), fill(get('sourceProtein'), 65 * r / 3))
}

function distinct(rows) {
  const ids = new Set(rows.flatMap(row => [...row.ids]))
  const missing = rows.filter(row => !row.completeIds)
  const count = missing.length
    ? [Math.max(ids.size, ...missing.map(row => row.totals.count[0])),
        missing.reduce((n, row) => n + (row.totals.count[1] - row.ids.size), ids.size)]
    : fixed(ids.size)
  return { ids, completeIds: !missing.length, count }
}

function weekStructure(get, records) {
  const weekly = distinct(records).count
  const [vegLow, vegHigh] = get('vegetables')
  const [darkLow, darkHigh] = get('darkVegetables')
  const darkShare = [vegHigh ? darkLow / vegHigh : 0, !vegHigh || !darkHigh ? 0 : vegLow ? darkHigh / vegLow : 1]
  const animal = ['fish', 'eggs', 'meat']
  const groupRatios = {
    grains: average([range(get('grains'), 200, 300), range(get('wholeGrains'), 50, 150),
      range(get('tubers'), 50, 100)]),
    vegetables: average([fill(get('vegetables'), 300), fill(darkShare, 0.5)]),
    fruit: range(get('fruit'), 200, 350),
    milk: fill(get('milk'), 300),
    soyNuts: range(sum(get('soy'), get('nuts')), 25, 35),
    animal: average(animal.map(key =>
      range(sum(...records.map(row => row.totals[key])), 300, key === 'eggs' ? 350 : 500)))
  }
  const animalDaily = known(sum(...animal.map(get)))
  const fishMeals = known(sum(...records.map(row => row.fishMeals)))
  const counts = sum(fill(get('count'), 12), fill(weekly, 25))
  const score = sum(counts, times(average(Object.values(groupRatios)), 2))
  return { score, counts, groupRatios, dailyCount: known(get('count')), weeklyCount: known(weekly),
    fishMeals, animalDaily, animalInRange: animalDaily == null ? null : animalDaily >= 120 && animalDaily <= 200 }
}

function gapsFor(get) {
  const gaps = []
  for (const [key, name, target, unit] of [
    ['protein', '蛋白质', 65, 'g'], ['fiber', '纤维', 25, 'g'], ['grains', '谷类', 200, 'g'],
    ['wholeGrains', '全谷物及杂豆', 50, 'g'], ['tubers', '薯类', 50, 'g'],
    ['vegetables', '蔬菜', 300, 'g'], ['fruit', '鲜果', 200, 'g'], ['milk', '奶类', 300, 'mL'],
    ['calcium', '钙', 800, 'mg']
  ]) {
    const value = known(get(key))
    if (value == null) gaps.push(`核实${name}摄入量`)
    else if (value < target) gaps.push(`${name}距全天目标差 ${target - value} ${unit}`)
  }
  const sodium = known(get('sodium'))
  if (sodium != null) gaps.push(`钠参考额度${sodium <= 2000 ? '余' : '超出'} ${Math.abs(2000 - sodium)} mg`)
  return gaps
}

const mass = { g: 1, mg: 0.001, μg: 0.000001 }

function convert(input, unit) {
  if (input == null || typeof input === 'number') return input
  if (input.unit === 'IU' && unit === 'μg RAE') return null
  if (input.unit === unit) return input.value
  if (input.unit === 'kJ' && unit === 'kcal') return input.value * 1000 / 4184
  return input.value * mass[input.unit] / mass[unit]
}

function nutrients(input, factor) {
  const values = mapValues(units, (unit, key) => times(amount(convert(input[key], unit)), factor))
  for (const [key, components] of Object.entries(equivalents)) {
    if (known(values[key]) == null) {
      values[key] = sum(...Object.entries(components).map(([source, ratio]) => times(values[source], ratio)))
    }
  }
  return values
}

function collect(input, trace, pending) {
  const rows = []
  const ids = new Set(input.foodIds)
  if (input.items) {
    for (const item of input.items) {
      if (item.amount === 0) continue
      const profile = item.profile
      const factor = item.amount == null ? null : item.amount / profile.per
      if (factor == null) pending.push(`核实 ${item.id ?? '原料'} 的${item.role === 'supplement' ? '补充剂剂量' : '实食量'}`)
      const counted = !['seasoning', 'supplement', 'garnish'].includes(item.role)
      if (counted && item.id && factor != null) ids.add(item.id)
      const values = nutrients(profile.nutrients ?? {}, factor)
      const weights = mapValues(groups, (unit, key) => {
        const value = profile.groups && Object.hasOwn(profile.groups, key)
          ? convert(profile.groups[key], unit) : profile.groups || !counted ? 0 : null
        return times(amount(value), factor)
      })
      if (profile.drySoyProteinPer100g != null) weights.soy = times(values.protein, 100 / profile.drySoyProteinPer100g)
      const proteinSources = ['soy', 'fish', 'milk', 'eggs', 'meat'].map(key => weights[key])
      if (profile.nutrients?.sourceProtein == null) {
        if (proteinSources.some(([low]) => low > 0) || profile.drySoyProteinPer100g) values.sourceProtein = values.protein
        else if (proteinSources.every(([, high]) => high === 0)) values.sourceProtein = fixed(0)
      }
      if (profile.nutrients?.qualityProtein == null) values.qualityProtein = values.sourceProtein
      if (profile.nutrients?.sodium == null && profile.nutrients?.salt != null) values.sodium = times(values.salt, 400)
      trace.push({ section: '2、4.2', item, factor, converted: mapValues({ ...values, ...weights }, known) })
      rows.push({ ...values, ...weights })
    }
  } else {
    trace.push({ section: '2', input })
    rows.push({ ...nutrients(input, 1), ...mapValues(groups, (unit, key) => amount(convert(input[key], unit))) })
  }
  const totals = mapValues({ ...units, ...groups }, (_, key) => sum(...rows.map(row => row[key])))
  if (input.items) {
    const unknown = input.items.filter(item => item.amount !== 0 && (!item.id || item.amount == null) && !['seasoning', 'supplement', 'garnish'].includes(item.role))
    totals.count = [ids.size, ids.size + unknown.length]
  }
  if (input.foodIds) totals.count = fixed(ids.size)
  return { totals, ids, completeIds: known(totals.count) === ids.size }
}

function withEvidence(input, path, evidence, errors) {
  if (!evidence) return input
  const result = { ...input }
  if (Array.isArray(input.items)) result.items = input.items.map((item, i) => {
    const base = `${path}.items[${i}]`
    const quantity = evidence[base + '.amount']
    if (quantity?.unit && quantity.unit !== item.unit) {
      errors.push({ path: base + '.amount', reason: '实食单位与证据不符' })
    }
    const profile = { ...item.profile }
    profile.nutrients = withEvidence(profile.nutrients ?? {}, base + '.profile.nutrients', evidence, errors)
    return { ...item, profile, amount: quantity?.kind === 'unknown' ? null : item.amount }
  })
  for (const [key, value] of Object.entries(input)) {
    const field = path + '.' + key
    const record = evidence[field]
    if (!record || value == null) continue
    if (record.kind === 'unknown') result[key] = null
    else if (record.unit && typeof value === 'number') result[key] = { value, unit: record.unit }
    else if (record.unit && record.unit !== value.unit) errors.push({ path: field, reason: '记录与证据的单位不一致' })
  }
  return result
}

function validate(input, path, errors) {
  function checkValues(values, schema, prefix) {
    for (const [key, unit] of Object.entries(schema)) {
      const value = values[key]
      if (value == null) continue
      const converted = convert(value, unit)
      if ((converted !== null && !nonnegative(converted)) || (typeof value === 'object' && !nonnegative(value.value))) {
        errors.push({ path: prefix + '.' + key, reason: `请核对非负用量与单位（${unit}）` })
      }
    }
  }
  checkValues(input, { ...units, ...groups }, path)
  if (input.foodIds && (input.items || !Array.isArray(input.foodIds)
      || input.foodIds.some(id => !id) || (input.count != null && input.count !== new Set(input.foodIds).size))) {
    errors.push({ path: path + '.foodIds', reason: '请核对实际去重的原料记录' })
  }
  if (input.items == null) return
  if (Object.keys(input).some(key => Object.hasOwn(units, key) || Object.hasOwn(groups, key))) {
    errors.push({ path, reason: '实食明细和成餐总量请择一提供' })
  }
  if (!Array.isArray(input.items)) return errors.push({ path, reason: '请核对实食明细' })
  input.items.forEach((item, i) => {
    const base = `${path}.items[${i}]`
    const fail = (field, reason) => errors.push({ path: base + '.' + field, reason })
    const profile = item.profile ?? {}
    if (item.amount != null && !nonnegative(item.amount)) fail('amount', '可食量须非负')
    if (profile.drySoyProteinPer100g != null && !positive(profile.drySoyProteinPer100g)) {
      fail('profile.drySoyProteinPer100g', '用于折算的干大豆蛋白质含量须为正')
    }
    if (!positive(profile.per)) fail('profile.per', '标签基数须为正')
    if (!item.unit || item.unit !== profile.unit) fail('unit', '实食单位与标签不符')
    if (!item.state || item.state !== profile.state) fail('state', '实食与成分数据的生熟状态不符')
    checkValues(profile.nutrients ?? {}, units, base + '.profile.nutrients')
    checkValues(profile.groups ?? {}, groups, base + '.profile.groups')
  })
}

function checkIntakes(totals, weekly, anomalies) {
  return Object.entries(references).map(([key, reference]) => {
    const amount = known(totals[key])
    const low = totals[key][0]
    const check = { key, ...reference, unit: units[key], amount, atLeast: low }
    check.notes = []
    const message = text => check.notes.push(`${reference.name} ${amount ?? '至少 ' + low} ${units[key]}，${text}`)
    if (low > reference.ul) message(`超过 UL ${reference.ul}`)
    if (weekly && amount != null) {
      if (amount < reference.ear) message(`低于 EAR ${reference.ear}，核实惯常摄入`)
      else if (amount < reference.rni) message(`低于 RNI ${reference.rni}`)
      else if (amount < reference.ai) message(`低于 AI ${reference.ai}，待核查`)
      else if (amount < reference.target) message(`低于参考量 ${reference.target}`)
      if (reference.range && (amount < reference.range[0] || amount > reference.range[1])) {
        message(`核对参考范围 ${reference.range.join('～')}`)
      }
    }
    anomalies?.push(...check.notes)
    return check
  })
}

function reviewRisk(plan, totals, pending) {
  const review = plan.review ?? {}
  const status = ['pass', 'reject'].includes(review.status) ? review.status : 'pending'
  const clearance = review.clearance ?? '核实单位、剂型、来源、频率和持续时间，补充适用证据与复核结论'
  const reasons = review.reasons ?? (status === 'pending' ? ['缺少营养风险复核'] : [])
  if (status === 'pending') pending.push(...reasons, clearance)
  const checks = checkIntakes(totals, plan.scope === 'week')
  for (const check of checks) {
    const target = vitamins[check.key] ?? minerals[check.key]
    if (target) {
      check.scoreTarget = target * (plan.scope === 'week' ? 1 : plan.share)
      check.achievement = fill(totals[check.key], check.scoreTarget)
    }
  }
  const missing = checks.filter(check => check.amount == null).map(check => check.name)
  if (missing.length) pending.push('核实摄入量及适用形式（含过量风险） ' + missing.join('、'))
  return { status, reasons, clearance, needsImprovement: review.needsImprovement === true,
    checks, source: '标准第 3、4 节 · 中国营养学会 DRIs 2023 表 9 及脚注' }
}

function ratioChecks(ratios, anomalies) {
  for (const [key, name, a, b] of [
    ['protein', '蛋白质', 10, 20], ['fat', '脂肪', 20, 30], ['carbs', '碳水', 50, 65],
    ['n3', '总 n-3', 0.5, 2], ['n6', '总 n-6', 2.5, 9], ['linoleic', '亚油酸', 4, Infinity],
    ['ala', 'α-亚麻酸', 0.6, Infinity]
  ]) {
    if (ratios[key] != null && (ratios[key] < a || ratios[key] > b)) {
      anomalies.push(`${name}供能比 ${ratios[key]}%，核对${b === Infinity ? ' AI ' + a : '范围 ' + a + '～' + b}%`)
    }
  }
  if (ratios.saturatedFat >= 10) anomalies.push('饱和脂肪供能比达到或超过 10%')
  if (ratios.addedSugar >= 10) anomalies.push('添加糖供能比达到或超过 10%')
}

function scoreSummary(plan, errors) {
  const data = plan.summary.nutrition
  const path = 'summary.nutrition'
  if (plan.origin !== 'game' || plan.scope !== 'week' || plan.days?.some(day => day.meals?.length)) {
    errors.push({ path, reason: '教学周汇总须与个人记录和逐餐明细分开' })
  }
  for (const key of ['fiber', 'sodium', 'calcium', 'dailyCount', 'weeklyCount']) {
    if (data[key] != null && !nonnegative(data[key])) errors.push({ path: path + '.' + key, reason: '汇总量须非负' })
  }
  const ratios = data.vitaminRatios ?? []
  if (!Array.isArray(ratios) || ratios.length > 11 || ratios.some(x => x != null && !nonnegative(x))) {
    errors.push({ path: path + '.vitaminRatios', reason: '请逐项核对 11 项维生素达标比例' })
  }
  if (errors.length) return { ok: false, errors }
  const full = new Set(data.full)
  const given = key => full.has(key) ? fixed(1) : [0, 1]
  const counts = sum(fill(amount(data.dailyCount), 12), fill(amount(data.weeklyCount), 25))
  const parts = {
    energy: times(given('energy'), 5),
    protein: times(given('protein'), 5),
    macros: times(given('macros'), 4),
    fiber: times(fill(amount(data.fiber), 25), 3),
    vitamins: times(average(Array.from({ length: 11 }, (_, i) => fill(amount(ratios[i]), 1))), 5),
    minerals: times(sum(fill(amount(data.calcium), minerals.calcium), data.otherMineralsFull ? fixed(8) : [0, 8]), 5/9),
    structure: sum(counts, times(given('groups'), 2)),
    limits: sum(limit(amount(data.sodium), 2000), given('addedSugar'), given('oil'), given('transFat'))
  }
  for (const [key, max] of Object.entries({ fiber: 3, vitamins: 5, minerals: 5, structure: 4, limits: 4 })) {
    if (full.has(key)) parts[key] = fixed(max)
  }
  const means = mapValues({ ...units, ...groups }, (_, key) => amount(data[key]))
  const pending = []
  const risk = reviewRisk(plan, means, pending)
  const gaps = gapsFor(key => means[key]).filter(line => !line.startsWith('核实'))
  const structure = { counts, dailyCount: data.dailyCount, weeklyCount: data.weeklyCount }
  const scores = { nutrition: sum(...Object.values(parts)) }
  const trace = [formulaTrace(plan, 1), { section: '4、9', input: data, parts }]
  return { ok: true, parts, daily: [], scores, trace, structure, pending, gaps, risk,
    average: mapValues(means, known), needsImprovement: risk.needsImprovement }
}

function formulaTrace(plan, r) {
  return {
    section: '2、4.1、4.2、7、8', evidence: plan.evidence, units: { ...units, ...groups },
    targetKcal: plan.targetKcal, share: r, factors, vitamins, minerals, equivalents,
    formula: {
      intake: '实食摄入量＝标签含量 × 实食可食量 ÷ 标签基数。供能比＝克数 × 供能系数 ÷ 实食能量 × 100%',
      conversion: '总钠优先，食盐每克约合钠 400 mg。干大豆等量＝豆制品蛋白质克数 × 100 ÷ 每百克干大豆蛋白质克数',
      curves: 'F＝min(1,x/t)，L＝max(0,min(1,2−x/t))，R＝min(F(x,a),L(x,b))，M 为固定分母平均',
      energy: '5 × max(0,min(1,(0.30−|能量/(T×r)−1|)/0.25))',
      protein: '3 × F(蛋白质,65r) + R(供能比,10,20) + F(优质蛋白,65r/3)',
      macros: '按供能比求 R(脂肪,20,30) + R(碳水,50,65) + L(饱和脂肪,10) + M(F(亚油酸,4),F(α-亚麻酸,0.6))',
      fiber: '3 × F(纤维,25r)',
      micro: '维生素与矿物质各 5 × M(F(日均摄入量,目标×r))，分别 11、9 项',
      structure: plan.scope === 'week' ? 'F(日均种数,12) + F(周种数,25) + 2 × M(六组比例)'
        : 'F(种数,12r) + F(谷薯,250r) + F(蔬果,500r) + F(指定来源蛋白,65r/3)',
      limits: 'L(钠,2000r) + min(L(添加糖,25r),L(添加糖供能比,10)) + L(烹调油,30r) + L(反式脂肪,2r)'
    }
  }
}
