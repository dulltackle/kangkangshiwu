const average = values => values.length ? values.reduce((a, b) => a + b) / values.length : null

function observation(version, tastings) {
  const days = tastings.filter(t => t.date).map(t => Date.parse(t.date)).sort((a, b) => a - b)
  const observedDays = version.observedDays ?? (days.length ? 1 + (days.at(-1) - days[0]) / 86400000 : null)
  const eatenCount = version.eatenCount ?? tastings.length
  const ready = observedDays >= 7 && eatenCount >= 3
  const start = days.length && version.observedDays == null ? days[0] + 6 * 86400000 : null
  const third = version.eatenCount == null ? days[2] : null
  const canRecord = t => ready && (!t.date || (
    (start == null || Date.parse(t.date) >= start) && (third == null || Date.parse(t.date) >= third)
  ))
  return { observedDays, eatenCount, ready, canRecord }
}

function validateScores(record, prefix, errors) {
  for (const key of ['taste', 'comfort', 'acceptance']) {
    const score = record[key]
    if (score != null && (!Number.isFinite(score) || score < 0 || score > 10)) {
      errors.push({ path: prefix + '.' + key, reason: '体验分应在 0～10 之间' })
    }
  }
}

function readVersion(plan, id, errors) {
  function checkOrigin(record, path) {
    if (record.origin && record.origin !== plan.origin) {
      errors.push({ path: path + '.origin', reason: '教学和个人试吃记录不能混用' })
    }
  }

  const version = plan.versions?.[id] ?? {}
  const tastings = version.tastings ?? []
  const path = 'versions.' + id
  checkOrigin(version, path)
  for (const key of ['observedDays', 'eatenCount']) {
    const n = version[key]
    if (n != null && (!Number.isSafeInteger(n) || n < 0)) {
      errors.push({ path: path + '.' + key, reason: '观察天数和实吃次数应为非负整数' })
    }
  }
  tastings.forEach((t, i) => {
    const prefix = `${path}.tastings[${i}]`
    if (t.date != null && (!Number.isFinite(Date.parse(t.date)) || new Date(t.date).toISOString().slice(0, 10) !== t.date)) {
      errors.push({ path: prefix + '.date', reason: '试吃日期须为有效的 YYYY-MM-DD 自然日' })
    }
    checkOrigin(t, prefix)
    validateScores(t, prefix, errors)
  })
  const { observedDays, eatenCount, ready, canRecord } = observation(version, tastings)
  const values = key => tastings.flatMap((t, i) => {
    if (key === 'acceptance' && !canRecord(t)) return []
    const fieldPath = `${path}.tastings[${i}].${key}`
    const field = plan.evidence?.[fieldPath]
    if (field) checkOrigin(field, 'evidence.' + fieldPath)
    return t[key] == null || (field && field.kind !== 'measured') ? [] : [t[key]]
  })
  const tastes = values('taste')
  const comfort = average(values('comfort'))
  const acceptance = average(values('acceptance'))
  const value = average(tastes)
  const minimumTaste = tastes.length ? Math.min(...tastes) : null

  return { taste: value, minimumTaste, comfort, acceptance, observedDays, eatenCount, ready }
}

export function assessEligibility(plan, risk) {
  const errors = []
  const evidence = plan.evidence ?? {}
  const rejected = []
  const pending = []

  function check(label, review, hint) {
    const detail = review?.reasons?.join('，')
    if (review?.status === 'reject') rejected.push(label + '未通过' + (detail ? '，' + detail : ''))
    else if (review?.status !== 'pass') pending.push([label + '待核实', detail, hint].filter(Boolean).join('，'))
  }

  const summary = plan.summary?.experience
  if (summary) {
    const path = 'summary.experience'
    if (plan.scope !== 'week' || plan.origin !== 'game' || plan.days?.some(d => d?.meals?.length)) {
      return { ok: false, errors: [{ path, reason: '体验汇总仅限教学周，不能与实吃明细混用' }] }
    }
    validateScores(summary, path, errors)
    check('食品安全', summary.safety, '暂缓试吃')
  }
  const counts = new Map()
  for (const day of plan.days ?? []) {
    if (!summary && !day?.meals) pending.push('缺少用餐记录')
    for (const { versionId } of day?.meals ?? []) {
      counts.set(versionId, (counts.get(versionId) ?? 0) + 1)
    }
  }
  for (const id of counts.keys()) {
    check((id ?? '未指定版本') + ' 食品安全', plan.versions?.[id]?.safety, '暂缓试吃')
  }
  check(plan.scope === 'week' ? '长期营养风险' : '本餐明显风险', risk, risk?.clearance)

  const missing = []
  const versions = Object.create(null)
  const warnings = []
  let taste = 0
  let total = 0
  const experience = [0, 0]

  function addExperience(id, { taste: value, comfort, acceptance }, count, ready) {
    if (comfort == null) missing.push(id + ' 饱腹舒适未知')
    if (acceptance == null) missing.push(id + (ready ? ' 长期接受度未知' : ' 长期接受度须观察至少 7 天且实吃 3 次'))
    total += count
    taste = taste == null || value == null ? null : taste + count * value
    for (const i of [0, 1]) {
      const x = i * 10
      experience[i] += count * (4 * (value ?? x) + 2 * (comfort ?? x) + 2 * (acceptance ?? x))
    }
  }

  if (summary) {
    check('每款必吃版口味', summary.tasteGate)
    if (summary.taste == null) pending.push('周汇总口味未知')
    else if (summary.taste < 6) rejected.push('周汇总口味低于 6 分')
    addExperience('周汇总', summary, 1, true)
  }
  for (const [id, count] of counts) {
    const record = readVersion(plan, id, errors)
    const { taste: value, minimumTaste, ready } = record
    versions[id] = { count, ...record }
    if (value >= 6 && minimumTaste < 6) warnings.push(id + ' 最低口味 ' + minimumTaste + ' 分')
    const required = plan.scope === 'meal' || plan.versions?.[id]?.required !== false
    if (value == null) {
      const list = required ? pending : missing
      list.push((id ?? '未指定版本') + ' 未实测口味')
    } else if (required && value < 6) rejected.push(id + ' 实测口味 ' + value + ' 分，低于 6 分')
    addExperience(id ?? '未指定版本', versions[id], count, ready)
  }
  if (!total) pending.push('缺少实际用餐版本和试吃记录')
  if (errors.length) return { ok: false, errors }
  return {
    trace: [{
      section: '第 3 节', risk, origin: plan.origin,
      records: summary ?? Object.fromEntries([...counts.keys()].map(id => [id, plan.versions?.[id]])),
      formula: '食品安全、营养风险和每款必吃版口味依次核查，已确认的否决优先。必吃版实测口味均值须至少 6 分'
    }, {
      section: '第 6、7 节', versions, evidence,
      formula: '各版 0.4 × 口味 + 0.2 × 饱腹舒适 + 0.2 × 长期接受，按本期实吃次数加权平均，未知项分别取 0、10 分'
    }],
    needsImprovement: risk?.needsImprovement === true,
    ok: true, versions, warnings, evidence,
    status: rejected.length ? 'reject' : pending.length ? 'pending' : 'pass',
    reasons: [...rejected, ...pending], pending: [...pending, ...missing],
    taste: !total || taste == null ? null : taste / total,
    scores: { experience: total ? experience.map(points => points / (10 * total)) : [0, 8] }
  }
}
