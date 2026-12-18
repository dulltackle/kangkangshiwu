import { foods, recipeItems } from './recipes.mjs'
import { validateRecipe } from './recipe-editor.mjs'
import { scoreMeal } from '../engine/meal.mjs'
import { references, equivalents, units as nutrientUnits } from '../engine/nutrition-reference.mjs'

const labels = {
  transFat: '反式脂肪', addedSugar: '添加糖', linoleic: '亚油酸', ala: 'α-亚麻酸',
  saturatedFat: '饱和脂肪', carbs: '可利用碳水', fat: '脂肪', energy: '能量', oil: '烹调油'
}
export function gaps(id) {
  const data = foods[id]?.profile.nutrients ?? {}
  return Object.keys({ ...labels, ...references }).filter(k => data[k] == null &&
    (!equivalents[k] || Object.keys(equivalents[k]).some(name => data[name] == null)))
    .map(k => [k, labels[k] ?? references[k].name])
}

export const doseUnits = { '片': '片', '粒': '粒', g: 'g', mL: 'mL' }
export const product = slot => ({
  per: slot === 'drink' ? '100' : '1', unit: slot === 'drink' ? 'mL' : '片', amount: '', nutrients: {}
})

export function productInfo({ amount, per, unit, nutrients }) {
  const entries = gaps().filter(([key]) => nutrients[key]).map(([key, name]) =>
    name + ' ' + +nutrients[key] + ' ' + nutrientUnits[key])
  return `实吃 ${+amount} ${unit} · 产品标签每 ${+per} ${unit} · ${entries.join('、') || '未补录'}`
}

export const slots = {
  breakfast: '早餐', lunch: '午餐', dinner: '晚餐', side: '配菜', snack: '加餐', drink: '饮品', supplement: '补充剂'
}
export function recipeSlots(current) {
  return Object.fromEntries(Object.entries(slots).filter(([k]) =>
    !['supplement', 'drink'].includes(k) || k === current))
}
export function labelInfo({ labels }) {
  return Object.entries(labels ?? {}).flatMap(([id, values]) => {
    const entries = gaps(id).filter(([key]) => values[key]).map(([key, name]) =>
      name + ' ' + +values[key] + ' ' + nutrientUnits[key])
    return entries.length ? [foods[id].name + ' · 标签补录 · 每 100 g · ' + entries.join('、')] : []
  })
}
export const goals = { lose: '减脂', maintain: '维持' }
export const amounts = { unknown: '未知', measured: '实测 · 本人称重', estimated: '有据估算 · 包装标重分摊' }
export const prices = {
  unknown: '未知', measured: '实测 · 超市小票', market: '实测 · 市场收据', estimated: '有据估算 · 同期零售报价',
  included: '实测 · 已含在外购餐费'
}
export const units = { '元/kg': '元／kg', '元/斤': '元／斤', '元/L': '元／升' }
export const extras = { energy: '水电燃气', supply: '耗材', delivery: '配送', transport: '交通', supplement: '补充剂',
  takeout: '外购餐', loss: '另付损耗', other: '其他' }
export const timeKinds = { active: '动手', wash: '洗碗动手', buy: '采购动手', reheat: '复热动手',
  watch: '看守', intermittent: '间歇干预', auto: '自动等待', free: '不占时' }
export const difficulties = { oil: '明显油膜', scrub: '残渣刷洗', soak: '浸泡或反复洗', disassemble: '拆洗缝隙' }
export const areas = { counter: '台面或水槽', stove: '灶台或内壁', floor: '地面或油烟机' }
export const checks = {
  operation: ['主动阶段最多 3 个', '无需精细刀工或控火', '不同时看顾两处热源', '开锅后介入最多 1 次'],
  procurement: ['一路买齐', '安全存得下', '无品牌、渠道或囤货要求'],
  decision: ['配方份量明确', '有常备替代', '安全范围内不易返工']
}
export const sources = {
  bills: { unknown: '未知', measured: '实测 · 已核账单', estimated: '有据估算 · 近期同餐账单' },
  clock: { unknown: '未知', measured: '实测 · 本人计时', estimated: '有据估算 · 同配方计时' },
  clean: { unknown: '未知', measured: '实测 · 当餐清点', estimated: '有据估算 · 同做法清单' }
}
export const receipt = () => ({ kind: 'unknown', date: '', gross: '', price: '', unit: '元/kg', cooked: '' })
export const segment = () => ({ kind: 'active', start: '', minutes: '' })
export const tasting = date => ({ date, taste: '', comfort: '', acceptance: '' })
export const storage = { unknown: '未知', fridge: '冷藏', frozen: '冷冻', warm: '热藏' }
export const thaw = { unknown: '未知', none: '不需解冻', fridge: '冷藏解冻', machine: '设备解冻' }
export const reheat = { unknown: '未知', microwave: '微波炉', steam: '蒸热', stove: '锅内加热' }
export const safety = { pending: '待核实', pass: '已核实通过', reject: '明确危险' }
export const review = { pending: '待复核', pass: '已复核通过', improve: '一般偏差，需改良', reject: '明确风险' }
const blank = (keys, value) => Object.fromEntries(Object.keys(keys).map(k => [k, value]))

export function newRecord(id) {
  const now = new Date()
  const date = new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  return {
    id, parent: '', name: '', date, slot: 'lunch', goal: 'lose', target: '1950', portions: '1',
    numerator: '', denominator: '', grams: {}, group: 0, pick: null, device: 0, method: 0, amount: 'unknown',
    receipts: {}, bills: 'unknown', extra: blank(extras, ''), price: '', lifetime: '', uses: '',
    clock: 'unknown', times: [], clean: 'unknown', tools: '', wash: blank({ ...difficulties, ...areas }, false),
    flavor: '', storage: 'unknown', temperature: '', hours: '', thaw: 'unknown', reheat: 'unknown', duration: '',
    safety: 'pending', review: 'pending', tastings: [],
    operation: checks.operation.map(() => ''), procurement: checks.procurement.map(() => ''), decision: checks.decision.map(() => '')
  }
}

const validDate = date => /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date

export function checkRecord(a) {
  if (!a.name.trim() || !validDate(a.date)) return '请填写食谱名称和有效日期。'
  if (!(+a.target > 0)) return '日目标须大于 0。'
  if (!(+a.portions > 0)) return '实吃份数须大于 0。'
  if (a.numerator || a.denominator) {
    if (!(+a.denominator > 0)) return '份额分母须大于 0。'
    if (!(+a.numerator > 0 && +a.numerator <= +a.denominator)) return '份额须大于 0 且不超过 1。'
  }
  if (a.product) {
    if (!(+a.product.amount > 0)) return '实吃剂量须大于 0。'
    if (!(+a.product.per > 0)) return '标签基数须大于 0。'
  } else {
    const recipeError = validateRecipe(a)
    if (recipeError) return recipeError
  }
  for (const [id, row] of Object.entries(a.receipts)) {
    const { name } = foods[id]
    if (row.cooked && !(+row.cooked > 0)) return name + '熟重须大于 0。'
    if (row.kind === 'unknown' && (row.gross || row.price)) return '请指定' + name + '价格来源。'
    if (row.kind === 'unknown' || row.kind === 'included') continue
    if (!validDate(row.date)) return '请核实' + name + '价格日期。'
    if (row.gross && +row.gross < +a.grams[id] && a.amount !== 'unknown') return name + '毛重不能小于可食量，请核对生熟口径。'
  }
  if (a.bills === 'unknown' && (Object.values(a.extra).some(Boolean) || a.price || a.uses || a.lifetime)) return '请核实其他费用来源。'
  if (a.times.some(t => +t.start < 0 || +t.minutes < 0)) return '计时起点与时长须为非负数。'
  if (+a.hours < 0 || +a.duration < 0) return '储存与复热时长须为非负数。'
  if (a.method === 2 && a.safety === 'pass' &&
    ([a.storage, a.thaw, a.reheat].includes('unknown') || !a.temperature || !a.hours || !(+a.duration > 0))) {
    return '复热版须核实储存、解冻与复热条件，否则安全请选择待核实。'
  }
  const dates = a.tastings.map(t => Date.parse(t.date)).sort((x, y) => x - y)
  for (const t of a.tastings) {
    if (!validDate(t.date)) return '请核实试吃日期。'
    if (![t.taste, t.comfort, t.acceptance].some(Boolean)) return '请填写本人试吃分数或删除空记录。'
    if (t.acceptance && !(Date.parse(t.date) >= dates[2] && Date.parse(t.date) >= dates[0] + 6 * 86400000)) {
      return '长期接受须跨 7 天且至少实吃 3 次，未达标请留空。'
    }
  }
  return ''
}

const num = s => s === '' ? null : +s
const flags = values => values.map(v => v === '' ? null : v === 'yes')

function workload(a, evidence) {
  const prefix = 'days[0].meals[0].burden.'
  const costs = Object.values(a.receipts).map((row, i) => {
    const { kind, unit, date } = row
    const source = prices[kind]
    const key = prefix + 'costs[' + i + ']'
    const proof = { kind: ['market', 'included'].includes(kind) ? 'measured' : kind, source, date, basis: source }
    evidence[key + '.price'] = { ...proof, kind: row.price ? proof.kind : 'unknown', unit }
    evidence[key + '.grossG'] = { ...proof, kind: row.gross ? proof.kind : 'unknown', unit: 'g' }
    return { kind: 'ingredient', price: num(row.price), grossG: num(row.gross), unit, included: kind === 'included' }
  })
  for (const key of Object.keys(sources)) {
    const kind = a[key]
    const source = sources[key][kind]
    evidence[prefix + key] = { kind, source, basis: source, date: a.date }
  }
  if (a.bills === 'unknown') costs.push({ kind: 'other' })
  for (const [kind, value] of Object.entries(a.extra)) if (value !== '') costs.push({ kind, yuan: +value })
  if (a.price || a.lifetime || a.uses) costs.push({ kind: 'equipment', price: num(a.price), lifetimeUses: num(a.lifetime), uses: num(a.uses) })
  const time = a.clock === 'unknown' ? null : a.times.map(({ kind, start, minutes }) => ({
    kind: ['wash', 'buy', 'reheat'].includes(kind) ? 'active' : kind, task: kind,
    ...(start === '' ? {} : { start: +start }), minutes: num(minutes)
  }))
  const selected = labels => Object.keys(labels).filter(k => a.wash[k])
  const wash = a.clean === 'unknown' ? null : {
    items: a.tools.split(/[、,，\n]/).map(s => s.trim()).filter(Boolean),
    difficulty: selected(difficulties), areas: selected(areas)
  }
  return { costs, time, wash, operation: flags(a.operation), decision: flags(a.decision) }
}

export function personalPlan(a, weekLabels) {
  const { id, date, slot } = a
  const evidence = {}
  const items = recipeItems(a.grams)
  items.forEach((item, i) => {
    const key = 'days[0].meals[0].nutrition.items[' + i + ']'
    const food = item.id.slice(4)
    const nutrients = { ...item.profile.nutrients }
    for (const values of [weekLabels?.[food], a.labels?.[food]]) {
      for (const [k, value] of Object.entries(values ?? {})) {
        if (value === '') continue
        nutrients[k] = +value
        evidence[key + '.profile.nutrients.' + k] = {
          kind: 'estimated', source: '产品营养标签', basis: '同规格每 100 g 标示量', date, unit: nutrientUnits[k]
        }
      }
    }
    item.profile = { ...item.profile, nutrients }
    if (a.amount === 'unknown') item.amount = null
    evidence[key + '.amount'] = { kind: a.amount, source: amounts[a.amount], basis: amounts[a.amount], unit: 'g', date }
    const { source, version, basis } = item.profile
    evidence[key + '.profile'] = { kind: 'estimated', source, version, basis, unit: 'g' }
  })
  if (a.product) {
    const { per, unit, amount, nutrients } = a.product
    const key = 'days[0].meals[0].nutrition.items[0]'
    const source = '产品营养标签'
    const basis = `每 ${+per} ${unit} 标示量`
    evidence[key + '.amount'] = { kind: 'measured', source: '本人实吃记录', unit, date }
    evidence[key + '.profile'] = { kind: 'estimated', source, basis, unit, date }
    items.push({ id, amount: +amount, unit, role: slot, state: 'ready',
      profile: { per: +per, unit, state: 'ready', source, basis,
        nutrients: Object.fromEntries(Object.entries(nutrients).map(([k, value]) => [k, num(value)])) } })
  }
  const meal = { id, slot, versionId: id, complete: true, portions: +a.portions, nutrition: { items }, burden: workload(a, evidence) }
  const tastings = a.tastings.map((t, i) => {
    const row = { date: t.date, origin: 'personal' }
    for (const key of ['taste', 'comfort', 'acceptance']) {
      row[key] = num(t[key])
      evidence['versions.' + id + '.tastings[' + i + '].' + key] = {
        kind: row[key] == null ? 'unknown' : 'measured', origin: 'personal', source: '本人试吃', date: t.date, unit: '分'
      }
    }
    return row
  })
  const needsImprovement = a.review === 'improve'
  return {
    scope: 'meal', origin: 'personal', id, goal: a.goal, targetKcal: +a.target, evidence, procurement: flags(a.procurement),
    share: a.denominator ? +a.numerator / +a.denominator : null,
    review: { status: needsImprovement ? 'pass' : a.review, needsImprovement },
    days: [{ date, meals: [meal] }], versions: { [id]: { origin: 'personal', safety: { status: a.safety }, required: true, tastings } }
  }
}

const object = value => value != null && typeof value === 'object' && !Array.isArray(value)
const matches = (value, template) => object(value) && Object.keys(value).length === Object.keys(template).length &&
  Object.keys(template).every(k => Object.hasOwn(value, k) && typeof value[k] === typeof template[k])
const index = (n, count) => Number.isInteger(n) && n >= 0 && n < count
const decimal = s => s === '' || (s.trim() !== '' && Number.isFinite(+s))
const selections = { slot: slots, goal: goals, amount: amounts, storage, thaw, reheat, safety, review, ...sources }

function validShape(a, n) {
  const template = newRecord('m' + n)
  if (a?.product !== undefined) {
    template.product = product(a.slot)
    const p = a.product
    if (!['drink', 'supplement'].includes(a.slot) || Object.keys(a.grams).length ||
      !matches(p, template.product) || !Object.hasOwn(doseUnits, p.unit) || ![p.amount, p.per].every(decimal) ||
      !object(p.nutrients) || !Object.entries(p.nutrients).every(([key, value]) =>
        gaps().some(([k]) => k === key) && typeof value === 'string' && decimal(value))) return false
  }
  if (a?.labels !== undefined) {
    template.labels = {}
    if (!object(a.labels) || !Object.entries(a.labels).every(([id, values]) =>
      Object.hasOwn(a.grams, id) && object(values) && Object.entries(values).every(([key, value]) =>
        gaps(id).some(([k]) => k === key) && typeof value === 'string' && decimal(value)))) return false
  }
  if (a?.pick !== null) template.pick = 0
  if (!matches(a, template) || a.id !== template.id || (a.parent &&
    (!/^m[1-9]\d*$/.test(a.parent) || +a.parent.slice(1) >= n))) return false
  if (!index(a.group, 6) || !index(a.device, 7) || !index(a.method, 3) ||
    (a.pick != null && !index(a.pick, foods.length))) return false
  if (!Object.entries(selections).every(([k, options]) => Object.hasOwn(options, a[k]))) return false
  if (!object(a.grams) || !object(a.receipts) || Object.keys(a.grams).length !== Object.keys(a.receipts).length) return false
  for (const [id, value] of Object.entries(a.grams)) {
    const row = a.receipts[id]
    if (!index(+id, foods.length) || String(+id) !== id || !(Number.isFinite(value) || typeof value === 'string' && decimal(value))) return false
    if (!matches(row, receipt()) || !Object.hasOwn(prices, row.kind) || !Object.hasOwn(units, row.unit) ||
      ![row.gross, row.price, row.cooked].every(decimal)) return false
  }
  if (!matches(a.wash, template.wash) || !matches(a.extra, template.extra) || !Object.values(a.extra).every(decimal)) return false
  if (![a.target, a.portions, a.numerator, a.denominator, a.price, a.lifetime, a.uses, a.temperature, a.hours, a.duration].every(decimal)) return false
  if (!Object.keys(checks).every(k => Array.isArray(a[k]) && a[k].length === checks[k].length &&
    a[k].every(v => ['', 'yes', 'no'].includes(v)))) return false
  if (!Array.isArray(a.times) || !a.times.every(t => matches(t, segment()) && Object.hasOwn(timeKinds, t.kind) &&
    decimal(t.start) && decimal(t.minutes))) return false
  return Array.isArray(a.tastings) && a.tastings.every(t => matches(t, tasting('')) &&
    [t.taste, t.comfort, t.acceptance].every(decimal))
}

export function validPersonal({ meals = [], mealDraft }) {
  return Array.isArray(meals) && meals.every((a, i) => validShape(a, i + 1) && !checkRecord(a) && scoreMeal(personalPlan(a)).ok) &&
    (mealDraft === undefined || validShape(mealDraft, meals.length + 1))
}
