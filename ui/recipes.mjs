import { nutrients, rows } from './usda.mjs'

const reports = {
  P1: '2026 年 10 月 19～25 日', P2: '2026 年 10 月 5～11 日',
  P3: '2026 年 6 月 1～7 日', P4: '2021 年 8 月底', P6: '2021 年 4 月 24～30 日'
}
const prices = [
  [19.97], [23.17], [39.73], [96], [108], [21, 'P2', '白条鸡代估'], [21, 'P2', '白条鸡代估'],
  [22, 'P6'], [17.53, 'P4'], [92.37, 'P4', '虾类均价'], [16.96], [13.43, 'P4', '巴氏奶', 1.04],
  [17.29, 'P4'], [5.71], [6.38], [9.96, 'P1', '豆油', 0.927], [26, 'P1', '花生油', 0.914],
  [16.65, 'P1', '菜籽油', 0.92], [6.73, 'P1', '调味品均价'], [4, 'P6', '深井食盐'],
  [8, 'P6'], [9.8, 'P6'], [11.96, 'P6'], [19.6, 'P6'], [10, 'P6'],
  ...Array(18).fill([7.76, 'P1', '蔬菜类均价']), ...Array(9).fill([7.75, 'P3', '蔬菜类均价']),
  ...Array(8).fill([12.06, 'P1', '水果类均价'])
]

const notes = {
  5: '带皮腿肉', 6: '去皮去骨', 7: '带皮鸭肉', 9: '去头带壳采购',
  11: '全脂未强化', 12: '全脂原味无添加糖', 13: '未强化白长米',
  14: '未强化白面粉', 17: '低芥酸菜籽油', 18: '大豆小麦酿造，添加糖待核',
  19: '含碘量待核', 24: '去荚', 32: '带皮', 50: '带皮', 52: '带皮'
}
function foodGroups(id) {
  if (id <= 7) return { meat: 100 }
  if (id <= 9) return { fish: 100 }
  if (id === 10) return { eggs: 100 }
  if (id <= 12) return { milk: 100 / 1.04 }
  if (id <= 14) return { grains: 100 }
  if (id === 21) return { soy: 100 }
  if (id === 22) return { grains: 100, wholeGrains: 100 }
  if (id === 23) return { nuts: 100 }
  if (id === 50) return { tubers: 100 }
  if (id >= 52) return { fruit: 100 }
  if (id < 25 || [27, 46, 51].includes(id)) return {}
  return { vegetables: 100, darkVegetables: [28, 30, 33, 34, 36, 39, 42, 47].includes(id) ? 100 : 0 }
}

const portions = {
  10: 50, 11: 200, 12: 150, 13: 90, 15: 5, 16: 5, 17: 5, 18: 8, 19: 1, 20: 5,
  21: 25, 22: 30, 23: 15, 24: 50, 27: 5, 33: 20, 46: 5, 50: 200, 51: 5
}
export const foods = rows.map(([name, ref, edible, data], id) => {
  const [price, code = 'P1', type = '单品监测', density] = prices[id]
  const conversion = density ? `，每升 ${price} 元，按 FAO 密度 ${density} g／mL 换算` : ''
  const priceInfo = `历史零售估算 · ${reports[code]} · ${type}${conversion}`
  const values = Object.fromEntries(nutrients.map((key, i) => [key, data[i]]))
  if (values.fiber != null && values.totalCarbs != null && values.totalCarbs >= values.fiber) values.carbs = values.totalCarbs - values.fiber
  const state = [11, 12, 15, 16, 17, 18, 19, 20].includes(id) ? 'ready' : 'raw'
  const profile = { per: 100, unit: 'g', state, nutrients: values, source: 'USDA FoodData Central · ' + ref,
    version: 'SR Legacy 2018-04', basis: notes[id] ?? '同类食材近似' }
  profile.groups = foodGroups(id)
  if (id === 24) profile.drySoyProteinPer100g = rows[21][3][nutrients.indexOf('protein')]
  values.oil = [15, 16, 17].includes(id) ? 100 : 0
  values.addedSugar = id === 18 ? null : id === 20 ? 100 : 0
  const role = id >= 15 && id <= 20 || [27, 46, 51].includes(id) ? 'seasoning' : 'food'
  return { id, image: id, name, role, per: portions[id] ?? 100, profile, priceInfo, yuan: price / (density ?? 1), yieldRate: edible / 100 }
})

export function foodDetail(id) {
  const { name, profile: p, priceInfo, yuan, yieldRate } = foods[id]
  const n = p.nutrients
  const grams = v => v == null ? '未知' : +v.toFixed(3) + ' g'
  return `<b>${name} · 每 100 g 可食${p.state === 'ready' ? '成品' : '生重'}</b>
    <p>${n.energy} kcal，蛋白质 ${grams(n.protein)}，脂肪 ${grams(n.fat)}，可利用碳水 ${grams(n.carbs)}，纤维 ${grams(n.fiber)}，钠 ${n.sodium} mg。</p>
    <small>${priceInfo}，约 ${yuan.toFixed(2)} 元／kg，预计食部 ${Math.round(yieldRate * 100)}%。</small>
    <small>${p.source} · ${p.version} · ${p.basis}。品种和部位可能有差异，碘、维生素 K 等缺测。</small>`
}

export function recipeItems(grams) {
  return foods.filter(f => Object.hasOwn(grams, f.id)).map(({ id, profile, role }) =>
    ({ id: 'food' + id, amount: +grams[id], role, unit: 'g', state: profile.state, profile }))
}

export const devices = [
  { name: '电饭煲', detail: '一锅焖制，自动等待', wait: 40, extraMin: 0, wash: ['内胆', '锅盖'] },
  { name: '微波炉', detail: '分次加热适用容器里的配菜，主食另煮', wait: 10, extraMin: 2, wash: ['微波碗', '防溅盖', '主食锅'] },
  { name: '空气炸锅', detail: '烤配菜，中途翻面，主食另煮', wait: 20, extraMin: 3, wash: ['炸篮', '托盘', '主食锅'] },
  { name: '燃气灶', detail: '分步煮炒，留在灶边看火', wait: 15, extraMin: 4, wash: ['主食锅', '炒锅', '锅铲'] },
  { name: '电压力锅', detail: '焖炖，等待包含安全泄压', wait: 35, extraMin: 1, wash: ['内胆', '锅盖', '密封圈'] },
  { name: '冷藏冷冻冰箱', detail: '分装冷藏或冷冻，另用电饭煲烹熟，核实储存与解冻条件', wait: 40, extraMin: 2, wash: ['内胆', '锅盖', '保鲜盒', '盒盖'] },
  { name: '电热水壶', detail: '只烧水，另用燃气灶煮食，留在灶边看火', wait: 12, extraMin: 2, wash: ['煮锅', '锅盖', '汤勺'] }
]
export const methods = ['现做', '分盘现做', '分盒复热']

function workload(grams, device, method) {
  const stove = device === 3 || device === 6
  const extra = method !== 0
  const reheat = method === 2
  const { wait, wash, extraMin } = devices[device]
  const ids = Object.keys(grams).map(Number)
  const handmade = ids.includes(14)
  const prep = ids.filter(id => foods[id].role === 'food').length * 0.5
  const active = 3 + prep + (handmade ? 10 : 0) + extraMin + (extra ? 1 : 0)
  const time = [
    { kind: 'active', minutes: active },
    { kind: stove ? 'watch' : device === 2 ? 'intermittent' : 'auto', minutes: wait }
  ]
  if (device === 6) time.push({ kind: 'auto', minutes: 4 })
  if (reheat) time.push({ kind: 'auto', minutes: 5 })
  const items = ['一套餐具', ...wash, '刀', '砧板']
  if (extra) items.push(...reheat ? ['饭盒', '饭盒盖'] : ['配菜盘'])
  time.push({ kind: 'active', minutes: items.length * 0.4, task: 'wash' })
  const difficulty = []
  if (ids.some(id => id < 8 || [15, 16, 17].includes(id))) difficulty.push('oil')
  if (device === 4) difficulty.push('disassemble')
  if (device === 2 || handmade) difficulty.push('scrub')
  const costs = ids.map(id => {
    const f = foods[id]
    return { kind: 'ingredient', price: f.yuan, unit: '元/kg', grossG: grams[id] / f.yieldRate, source: f.priceInfo }
  })
  costs.push({ kind: 'other', yuan: 0.4 + (stove ? 0.2 : 0) + method * 0.1 })
  return { time, costs, wash: { items, difficulty, areas: stove ? ['counter', 'stove'] : ['counter'] },
    operation: [!extra && !handmade, !stove && !handmade, true, !stove], decision: [true, null, null] }
}

export function recipePlan({ grams, device, method }) {
  const items = recipeItems(grams)
  const staple = items.some(({ profile: { groups: g } }) => g.grains || g.tubers)
  const protein = items.some(({ profile: { groups: g, drySoyProteinPer100g } }) =>
    g.meat || g.eggs || g.fish || g.milk || g.soy || drySoyProteinPer100g)
  const complete = staple && protein
  const burden = workload(grams, device, method)
  const versionId = [device, method, ...items.map(item => item.id + '-' + item.amount)].join('-')
  return {
    id: versionId, scope: 'meal', origin: 'game', targetKcal: 1950, share: 1 / 3, procurement: [true, null, true],
    versions: { [versionId]: { tastings: [] } },
    days: [{ meals: [{ id: 'lunch', slot: 'lunch', versionId, complete, portions: 1,
      nutrition: { items }, burden }] }]
  }
}

const preset = (name, image, grams, device, method, detail) => ({ name, image, grams, device, method, detail })
export const recipes = [
  preset('鸡腿蔬菜焖饭', 0, { 5:100, 13:90, 17:5, 18:8, 30:90, 36:90 }, 0, 0, '带皮腿肉、胡萝卜与米同焖，配熟西兰花。'),
  preset('蒜蓉青菜鸡胸饭', 1, { 6:120, 13:95, 16:8, 19:1, 28:180, 46:5 }, 3, 1, '鸡胸切片炒熟，蒜蓉油菜另装，配米饭。'),
  preset('苹果酸奶薯泥配蛋', 2, { 10:100, 12:150, 50:300, 52:150 }, 5, 1, '土豆煮熟压泥，搭配熟鸡蛋、苹果片与冷藏原味酸奶。'),
  preset('牛奶绿豆粥配蛋', 3, { 10:100, 11:200, 13:60, 22:30, 39:100 }, 0, 1, '南瓜绿豆与米煮粥，配牛奶和熟鸡蛋。'),
  preset('姜香鲤鱼青菜饭', 4, { 8:130, 13:90, 17:6, 18:8, 27:4, 28:160 }, 2, 1, '姜丝配去骨鲤鱼烤熟，另配米饭和熟青菜。'),
  preset('番茄炒蛋盖饭', 5, { 10:120, 13:90, 15:7, 19:1, 42:200, 51:5 }, 3, 0, '番茄炒出汁，加蛋炒熟，连汁盖饭。'),
  preset('青菜牛肉面', 6, { 3:100, 14:100, 18:10, 27:4, 28:150, 38:70 }, 6, 0, '水壶烧水后转锅，牛肉白萝卜煮汤，加入手切面和青菜煮熟。'),
  preset('虾仁毛豆蛋饭', 7, { 9:80, 10:50, 13:85, 17:5, 19:1, 24:45, 36:70 }, 1, 0, '另煮米饭，虾仁、去荚毛豆、胡萝卜与打散的蛋分别熟制后拌饭。'),
  preset('酱烧肉丁盖饭', 8, { 0:90, 13:85, 18:10, 33:15, 36:65, 51:5, 26:100 }, 3, 0, '腿肉和蔬菜切丁，酱烧熟透后浇在米饭上。'),
  preset('黄瓜肉末拌面', 9, { 0:90, 14:95, 18:8, 32:150, 46:5 }, 3, 1, '肉末炒熟调味，配独立切配的黄瓜丝与熟手切面。'),
  preset('五花卤蛋青菜饭', 10, { 1:45, 10:50, 13:80, 18:10, 20:3, 28:160 }, 4, 0, '五花肉和去壳熟蛋同卤，配熟青菜和米饭。'),
  preset('土豆胡萝卜鸡饭', 11, { 6:120, 13:75, 17:5, 19:1, 36:80, 49:50, 50:100 }, 4, 2, '鸡胸和根菜焖熟，配米饭分装，复热前核实保存条件。'),
  preset('白菜鲜肉水饺', 12, { 0:90, 14:100, 18:6, 27:3, 28:80, 37:120 }, 3, 1, '面粉和面擀皮，白菜与猪肉拌馅，包好煮熟，另配青菜。'),
  preset('肉末茄子饭', 13, { 0:80, 13:90, 17:5, 18:8, 46:5, 48:200 }, 1, 0, '茄子与肉末用适用容器分次加热至熟透，搭配另煮的米饭。'),
  preset('豆芽牛肉宽面', 14, { 3:100, 14:100, 16:8, 18:8, 41:140, 51:6 }, 3, 0, '手擀宽面煮熟，与炒熟的牛肉、豆芽合炒。'),
  preset('烤鸭黄瓜饭', 15, { 7:65, 13:85, 18:8, 32:150, 51:8 }, 2, 1, '带皮鸭肉烤熟切片，黄瓜和葱另用洁净工具切丝，配米饭。'),
  preset('荷包蛋菠菜汤面', 16, { 10:100, 14:110, 17:5, 19:1, 34:170 }, 6, 0, '水壶烧水后转锅，手切面、菠菜和鸡蛋分别煮熟，合成汤面。'),
  preset('鸡肉青菜焖饭', 17, { 6:110, 13:90, 16:5, 18:8, 28:130, 49:60 }, 0, 2, '鸡胸、洋葱和米焖熟，搭配熟青菜分装，核实保存后再复热。'),
  preset('青椒牛肉丝饭', 18, { 3:110, 13:90, 15:6, 18:8, 33:30, 49:110 }, 3, 0, '牛肉切丝炒熟，配青椒洋葱和米饭。'),
  preset('白菜猪肉馄饨汤', 19, { 0:85, 14:100, 18:6, 37:150, 51:8 }, 3, 0, '面粉和面擀薄皮，白菜猪肉拌馅包好，煮熟配葱花。')
]
