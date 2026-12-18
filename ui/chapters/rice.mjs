import { cooking, serve } from '../feedback.mjs'
import { scoreMeal } from '../../engine/meal.mjs'
import { ingredient, equipment, bindIngredient } from '../pantry.mjs'
import { esc, cat } from '../view.mjs'

function card(name, image, group, per, yuan, energy, protein, fat, carbs, saturatedFat, fiber, sodium) {
  return { name, image, group, per, yuan, nutrients: { energy, protein, fat, carbs, saturatedFat, fiber, sodium, oil: 0, addedSugar: 0 } }
}

const foods = {
  rice: card('大米', 13, 'grains', 90, 0.6, 335, 5, 1, 76, 0, 1, 5),
  chicken: card('鸡腿肉', 5, 'meat', 100, 2.4, 190, 18, 12, 0, 3, 0, 95),
  carrot: card('胡萝卜', 36, 'vegetables', 90, 0.7, 40, 1, 0, 10, 0, 2, 50),
  broccoli: card('西兰花', 30, 'vegetables', 90, 0.7, 40, 2, 0, 10, 0, 3, 50),
  egg: card('鸡蛋', 10, 'eggs', 100, 2, 145, 13, 10, 1, 3, 0, 140),
  potato: card('土豆', 50, 'tubers', 200, 1.6, 150, 4, 0, 32, 0, 4, 10)
}
const devices = ['电饭煲', '燃气灶']
const methods = ['焖饭', '分锅蒸']
const servings = ['现做', '微波复热']
const selected = a => Object.keys(foods).filter(id => Object.hasOwn(a.grams, id))

export function missing(a) {
  const ids = selected(a)
  const gaps = []
  if (!ids.length) gaps.push('餐盘还是空的')
  if (!ids.some(id => ['rice', 'potato'].includes(id))) gaps.push('缺少主食')
  if (!ids.some(id => ['chicken', 'egg'].includes(id))) gaps.push('缺少肉或蛋')
  if (!devices[a.device]) gaps.push('缺少厨具')
  if (!methods[a.method]) gaps.push('缺少做法')
  return gaps
}

export function ricePlan(a) {
  const ids = selected(a)
  const gas = a.device === 1
  const steam = a.method === 1
  const reheat = a.serving === 1
  const items = ids.map(id => {
    const { group, per, nutrients } = foods[id]
    return { id, amount: +a.grams[id], state: 'raw', unit: 'g',
      profile: { per, state: 'raw', unit: 'g', groups: { [group]: per }, nutrients, source: '第七章配方卡' } }
  })
  items.push({ id: 'seasoning', role: 'seasoning', amount: 1, unit: '份', state: 'ready',
    profile: { per: 1, unit: '份', state: 'ready', groups: {}, source: '第七章调味包',
      nutrients: { energy: 45, fat: 5, oil: 5, saturatedFat: 1, protein: 0, carbs: 0, fiber: 0, sodium: 600, addedSugar: 0 } } })
  const versionId = [a.device, a.method, a.serving ?? 0, ...ids.map(id => id + Number(a.grams[id]))].join('-')
  const burden = {
    costs: [...ids.map(id => ({ kind: 'ingredient', yuan: foods[id].yuan * (a.grams[id] / foods[id].per) })),
      { kind: 'ingredient', yuan: 0.2 }, { kind: 'other', yuan: 0.4 + gas * 0.2 + steam * 0.1 + reheat * 0.2 }],
    weightedMin: 4 + gas * 5 + steam * 2 + reheat,
    operation: [!steam, !gas, true, false], decision: [true, true, false],
    wash: { items: ['锅', '盖', '一套餐具', ...steam ? ['蒸盘'] : [], ...reheat ? ['饭盒', '盒盖'] : []],
      difficulty: ['oil'], areas: gas ? ['stove'] : [] }
  }
  return {
    id: versionId, scope: 'meal', origin: 'game', targetKcal: 1950, share: 1 / 3, procurement: [true, true, true],
    versions: { [versionId]: { tastings: [] } },
    days: [{ meals: [{ id: 'lunch', portions: 1, slot: 'lunch', versionId, complete: !missing(a).length,
      nutrition: { items }, burden }] }]
  }
}

export function riceResult(a) {
  return selected(a).length ? scoreMeal(ricePlan(a)) : null
}

function detail(id) {
  if (!Object.hasOwn(foods, id)) return '点卡查详情，再点餐盘。也可以直接拖入。'
  const { name, per, nutrients: n, yuan } = foods[id]
  return `<b>${name} · 每 ${per} g</b>　${yuan.toFixed(2)} 元，${n.energy} kcal，蛋白质 ${n.protein} g，脂肪 ${n.fat} g，碳水 ${n.carbs} g，饱和脂肪 ${n.saturatedFat} g，纤维 ${n.fiber} g，钠 ${n.sodium} mg。`
}

function options(key, list, a) {
  return `<div class="choices">${list.map((text, i) => `<button data-recipe="${key}" data-index="${i}" aria-label="${text}" aria-pressed="${a[key] === i}">
    ${key === 'device' ? equipment(i * 3) : ''}${text}
    ${key === 'device' && a.device === i ? cooking(i ? 'flame' : a.method ? 'steam' : 'bubble') : ''}</button>`).join('')}</div>`
}

export function plate(a) {
  const ids = selected(a)
  return `<div class="rice-work">
    <div>
      <div class="rice-pantry choices">${Object.entries(foods).map(([id, f]) =>
        `<button data-food="${id}" aria-label="${f.name}" aria-pressed="${a.pick === id}">${ingredient(f.image)}${f.name}</button>`).join('')}</div>
      <p class="rice-detail">${detail(a.pick)}</p>
    </div>
    <div>
      <button class="rice-plate" aria-label="放入餐盘">${ids.length ? cat(2) : equipment(7)}
        ${Object.hasOwn(foods, a.pick) ? '放入' + foods[a.pick].name : '放入餐盘'} · ${ids.length} 种</button>
      ${ids.map(id => `<div class="rice-row">${ingredient(foods[id].image)}<b>${foods[id].name}</b>
        <input type="number" inputmode="decimal" aria-label="${foods[id].name}克数" value="${esc(a.grams[id])}" min="0" step="any">g
        <button aria-label="移除${foods[id].name}" data-remove="${id}">移除</button></div>`).join('')}
    </div>
  </div>
  <div class="rice-tools">${options('device', devices, a)}${options('method', methods, a)}${options('serving', servings, a)}</div>
  <small>改味或更换复热方式，先核实安全，再重新试吃。</small>
  <details><summary>查看配方、时间和费用依据</summary>
    <p>第 9 节例一按本关配方卡拆分。可食生重按比例计营养和原料费，另配固定调味包 0.20 元，含油 5 g、饱和脂肪 1 g、钠 600 mg、能量 45 kcal，无添加糖。维生素、矿物质、必需脂肪酸和反式脂肪缺测。</p>
    <p>电饭煲焖饭折算 4 分钟，另费 0.40 元，洗锅、盖、餐具共 3 件，有油膜。改燃气灶须控火，多 5 分钟、0.20 元和灶台清理。分锅蒸增加操作阶段，多 2 分钟、0.10 元和蒸盘。微波复热多 1 分钟、0.20 元和饭盒、盒盖。均为关卡给定的折算增量，主动和等待未拆。</p>
  </details>`
}

export function bindPlate(root, a, change) {
  let grams = a.grams
  function put(id) {
    if (!Object.hasOwn(foods, id)) return
    change({ pick: id, grams: { ...grams, [id]: grams[id] ?? (id === 'rice' ? 80 : foods[id].per) } })
    serve(root.querySelector(`[data-remove="${id}"]`).parentElement.querySelector('.pantry-icon'))
  }
  const target = root.querySelector('.rice-plate')
  target.onclick = () => put(a.pick)
  for (const button of root.querySelectorAll('[data-food]')) {
    const id = button.dataset.food
    bindIngredient(button, target, () => change({ pick: id }), () => put(id))
  }
  for (const button of root.querySelectorAll('[data-recipe]')) {
    button.onclick = () => change({ [button.dataset.recipe]: +button.dataset.index })
  }
  for (const button of root.querySelectorAll('[data-remove]')) {
    const id = button.dataset.remove
    button.onclick = () => {
      const next = { ...grams }
      delete next[id]
      change({ grams: next })
    }
    const input = button.parentElement.querySelector('input')
    input.oninput = () => {
      grams = { ...grams, [id]: input.value }
      change({ grams }, false)
    }
  }
}

export function validatePlate(a) {
  const id = selected(a).find(id => !(a.grams[id] > 0 && Number.isFinite(+a.grams[id])))
  return id ? foods[id].name + '克数须大于 0，未吃请移除。' : ''
}
