import { cooking, serve } from './feedback.mjs'
import { esc, cat } from './view.mjs'
import { ingredient, equipment, bindIngredient } from './pantry.mjs'
import { foods, foodDetail, devices, methods } from './recipes.mjs'

const groups = {
  肉蛋奶: [0,1,2,3,4,5,6,7,8,9,10,11,12],
  米面豆: [13,14,21,22,23,24,50],
  调味: [15,16,17,18,19,20,27,46,51],
  瓜茄: [25,26,31,32,33,39,42,43,48],
  时蔬: [28,29,30,34,35,36,37,38,40,41,44,45,47,49],
  鲜果: [52,53,54,55,56,57,58,59]
}

export function editor(a) {
  const items = foods.filter(f => Object.hasOwn(a.grams, f.id))
  const pick = foods[a.pick]
  const heat = ['steam', 'steam', 'steam', 'flame', 'bubble', null, 'bubble'][a.device]
  return `<div class="rice-work"><div>
    <div class="choices food-groups">${Object.keys(groups).map((name, i) =>
    `<button aria-label="${name}" data-group="${i}" aria-pressed="${a.group === i}">${name}</button>`).join('')}</div>
    <div class="rice-pantry choices shelf">${Object.values(groups)[a.group].map(i =>
      `<button aria-label="${foods[i].name}" data-food="${i}" aria-pressed="${i === a.pick}">${ingredient(i)}${foods[i].name}</button>`).join('')}</div>
    </div><div>
      <button class="rice-plate" aria-label="放入餐盘" ${pick ? '' : 'disabled'}>
        ${items.length ? cat(2) : equipment(7)}${pick ? '放入' + pick.name : '点卡或拖到这里'} · ${items.length} 种</button>
      ${pick ? foodDetail(a.pick) : ''}
      ${items.map(({ id, name }) => `<div class="rice-row">${ingredient(id)}<b>${name}</b>
        <input type="number" inputmode="decimal" aria-label="${name}克数" min="0" step="any" value="${esc(a.grams[id])}" data-grams="${id}">g
        <button data-remove="${id}" aria-label="移除${name}">移除</button></div>`).join('')}
    </div></div>
    <div class="choices recipe-tools">${devices.map(({ name }, i) =>
      `<button aria-label="${name}" data-device="${i}" aria-pressed="${a.device === i}">${equipment(i)}${heat && a.device === i ? cooking(heat) : ''}${name}</button>`).join('')}</div>
    <p>${devices[a.device].name} · ${devices[a.device].detail}。</p>
    <div class="choices">${methods.map((name, i) =>
      `<button aria-label="${name}" data-method="${i}" aria-pressed="${a.method === i}">${name}</button>`).join('')}</div>
    ${a.method === 2 ? '<small>复热前核实分装、储存、解冻和容器安全，复热版另行试吃。</small>' : ''}`
}

export function bindEditor(root, a, change) {
  for (const key of ['group', 'method', 'device']) {
    for (const b of root.querySelectorAll(`[data-${key}]`)) b.onclick = () => change({ [key]: +b.dataset[key] })
  }
  const plate = root.querySelector('.rice-plate')
  let grams = a.grams
  function put(id) {
    const amount = grams[id] == null ? foods[id].per : +grams[id] + foods[id].per
    change({ pick: id, grams: { ...grams, [id]: amount } })
    serve(root.querySelector(`[data-grams="${id}"]`).parentElement.querySelector('.pantry-icon'))
  }
  plate.onclick = () => put(a.pick)
  for (const b of root.querySelectorAll('[data-food]')) {
    const id = +b.dataset.food
    bindIngredient(b, plate, () => change({ pick: id }), () => put(id))
  }
  for (const b of root.querySelectorAll('[data-remove]')) {
    b.onclick = () => {
      const next = { ...grams }
      delete next[b.dataset.remove]
      change({ grams: next })
    }
  }
  for (const input of root.querySelectorAll('[data-grams]')) {
    input.oninput = () => {
      grams = { ...grams, [input.dataset.grams]: input.value }
      change({ grams }, false)
    }
  }
}

export function validateRecipe({ grams }) {
  if (!Object.keys(grams).length) return '从空盘开始，选食材后点餐盘，或直接拖入。'
  for (const [id, amount] of Object.entries(grams)) {
    if (!(+amount > 0 && Number.isFinite(+amount))) return foods[id].name + '克数须大于 0，未吃请移除。'
  }
  return ''
}
