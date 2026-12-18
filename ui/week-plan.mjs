import { newRecord, personalPlan, slots, safety, goals, review } from './personal.mjs'
import { assessEligibility } from '../engine/eligibility.mjs'
import { foods } from './recipes.mjs'
import { vitamins, minerals, references, equivalents } from '../engine/nutrition-reference.mjs'
import { comparePlans } from '../engine/compare.mjs'

const labels = {
  transFat: '反式脂肪', addedSugar: '添加糖', linoleic: '亚油酸', ala: 'α-亚麻酸',
  saturatedFat: '饱和脂肪', carbs: '可利用碳水', fat: '脂肪'
}
export function gaps(id) {
  const data = foods[id].profile.nutrients
  return Object.keys({ ...labels, ...vitamins, ...minerals }).filter(k => data[k] == null &&
    (!equivalents[k] || Object.keys(equivalents[k]).some(name => data[name] == null)))
    .map(k => [k, labels[k] ?? references[k].name])
}
export function ingredients(a, records) {
  return [...new Set(a.days.flat().filter(Boolean).flatMap(row => Object.keys(records[row.version - 1].grams)))]
}
export const ranges = { costYuan: '日均费用', weightedMin: '日均折算时间' }

export function newWeek() {
  const { goal, target, date } = newRecord()
  return { name: '', date, goal, target, parent: 0, review: 'pending', procurement: ['', '', ''],
    labels: {}, costYuan: ['', ''], weightedMin: ['', ''], batches: [], days: Array(7).fill(null) }
}

export function dateAt(a, i) {
  const time = Date.parse(a.date) + i * 86400000
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : ''
}

export const extra = slot => ['snack', 'drink', 'supplement'].includes(slot)

export function plan(a, records) {
  const evidence = {}, versions = {}, batches = {}
  const prefix = 'days[0].meals[0]'
  for (const [i, batch] of a.batches.entries()) {
    const source = personalPlan(records[batch.source - 1])
    const id = 'b' + (i + 1)
    batches[id] = { eatenPortions: +batch.total, burden: source.days[0].meals[0].burden }
    for (const [path, value] of Object.entries(source.evidence)) {
      if (path.startsWith(prefix + '.burden')) evidence[path.replace(prefix, 'batches.' + id)] = value
    }
  }
  const days = a.days.map((items, i) => {
    const meals = items?.map((row, j) => {
      const source = personalPlan(records[row.version - 1])
      const meal = source.days[0].meals[0]
      for (const [index, item] of meal.nutrition.items.entries()) {
        if (row.slot === 'supplement') item.role = 'supplement'
        const values = a.labels[item.id.slice(4)]
        if (!values) continue
        const nutrients = { ...item.profile.nutrients }
        for (const [key, value] of Object.entries(values)) {
          if (value === '') continue
          nutrients[key] = +value
          evidence[`days[${i}].meals[${j}].nutrition.items[${index}].profile.nutrients.${key}`] = {
            kind: 'estimated', source: '产品营养标签', basis: '同规格每 100 g 标示量', date: a.date
          }
        }
        item.profile = { ...item.profile, nutrients }
      }
      const onlyBatch = row.batch && row.charge === 'none'
      if (row.batch) {
        meal.batchId = 'b' + row.batch
        meal.portions = +row.portions
        if (onlyBatch) meal.burden = { costs: [], time: [], wash: { items: [], difficulty: [], areas: [] } }
      }
      versions[source.id] ??= source.versions[source.id]
      if (row.batch) {
        const check = versions[source.id].safety
        const batch = a.batches[row.batch - 1]
        const statuses = [check.status, batch.safety, records[batch.source - 1].safety]
        check.status = statuses.includes('reject') ? 'reject' : statuses.includes('pending') ? 'pending' : 'pass'
      }
      for (const [path, value] of Object.entries(source.evidence)) {
        if (onlyBatch && path.startsWith(prefix + '.burden')) continue
        evidence[path.replace(prefix, `days[${i}].meals[${j}]`)] = value
      }
      meal.id = `d${i}m${j}`
      meal.slot = row.slot
      if (extra(row.slot) && row.wash) meal.washTo = row.wash
      return meal
    }) ?? null
    return { date: dateAt(a, i), meals }
  })
  const ordered = days.flatMap(day => day.meals ?? [])
  const main = meal => !extra(meal.slot)
  ordered.forEach((meal, i) => {
    if (!meal.washTo) return
    meal.washTo = (meal.washTo === 'before'
      ? ordered.slice(0, i).findLast(main) : ordered.slice(i + 1).find(main))?.id ?? 'missing'
  })
  const needsImprovement = a.review === 'improve'
  const rejected = ordered.some(meal => records[+meal.versionId.slice(1) - 1].review === 'reject')
  const review = { status: rejected ? 'reject' : needsImprovement ? 'pass' : a.review, needsImprovement }
  const procurement = a.procurement.map(v => v ? v === 'yes' : null)
  const base = {}
  for (const [key, label] of Object.entries(ranges)) {
    if (a[key].some(Boolean)) base[key] = { range: a[key].map(v => v === '' ? null : +v), label }
  }
  const result = { id: 'week', review, procurement, uncertainty: { base }, scope: 'week', origin: 'personal', goal: a.goal, targetKcal: +a.target, days, evidence, versions, batches }
  if (ordered.some(row => row.batchId)) {
    const stats = assessEligibility(result).versions
    const reheated = ordered.filter(meal => meal.batchId && records[+meal.versionId.slice(1) - 1].method === 2)
    const tastes = reheated.map(meal => stats[meal.versionId].taste)
    result.batchReview = {
      safety: { status: a.batches.every(batch => batch.safety === 'pass') ? 'pass' : 'pending' },
      portions: ordered.reduce((sum, meal) => sum + meal.portions, 0),
      reheatTaste: tastes.length && tastes.every(Number.isFinite) ? tastes.reduce((sum, n) => sum + n) / tastes.length : null
    }
  }
  return result
}

export function error(a, records) {
  if (!a.name.trim()) return '请填写方案名称。'
  if (!a.date || dateAt(a, 0) !== a.date || dateAt(a, 6).startsWith('+')) return '请填写有效起始日。'
  if (!(+a.target > 0)) return '日目标须大于 0。'
  for (const row of a.days.flat()) {
    if (row?.batch && !row.charge) return '请确认当餐额外负担，避免重复计入整批费用。'
  }
  const result = comparePlans([plan(a, records)])
  if (!result.ok) return result.errors[0].reason
}

const object = row => row && typeof row === 'object' && !Array.isArray(row)
const shape = (row, keys) => object(row) && Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row, k))
const number = s => typeof s === 'string' && (s === '' || (s.trim() && Number.isFinite(+s)))
const option = (table, key) => typeof key === 'string' && Object.hasOwn(table, key)
const index = (n, size) => Number.isInteger(n) && n > 0 && n <= size
const choice = (s, size) => typeof s === 'string' && String(+s) === s && index(+s, size)

function validShape(a, i, meals) {
  if (!shape(a, Object.keys(newWeek())) || typeof a.name !== 'string' || typeof a.date !== 'string' ||
    !number(a.target) || !option(goals, a.goal) || !option(review, a.review) ||
    !(a.parent === 0 || index(a.parent, i))) return false
  if (!Array.isArray(a.procurement) || a.procurement.length !== 3 ||
    a.procurement.some(s => !['', 'yes', 'no'].includes(s))) return false
  if (!Object.keys(ranges).every(k => Array.isArray(a[k]) && a[k].length === 2 && a[k].every(number))) return false
  if (!object(a.labels) || !Object.entries(a.labels).every(([id, values]) =>
    (choice(id, foods.length - 1) || id === '0') && object(values) && Object.entries(values).every(([key, v]) =>
      gaps(id).some(([k]) => key === k) && number(v)))) return false
  if (!Array.isArray(a.batches) || !a.batches.every(b => shape(b, ['source', 'total', 'safety']) &&
    choice(b.source, meals.length) && number(b.total) && option(safety, b.safety))) return false
  return Array.isArray(a.days) && a.days.length === 7 && a.days.every(rows => rows === null ||
    Array.isArray(rows) && rows.every(r => shape(r, ['version', 'slot', 'wash', 'batch', 'portions', 'charge']) &&
      index(r.version, meals.length) && option(slots, r.slot) && ['', 'before', 'after'].includes(r.wash) &&
      (r.batch === '' || choice(r.batch, a.batches.length)) && number(r.portions) && ['', 'none', 'add'].includes(r.charge)))
}

export function validWeeks({ weeks = [], weekDraft, meals = [] }) {
  return Array.isArray(meals) && Array.isArray(weeks) && weeks.every((a, i) => validShape(a, i, meals) && !error(a, meals)) &&
    (weekDraft === undefined || validShape(weekDraft, weeks.length, meals))
}
