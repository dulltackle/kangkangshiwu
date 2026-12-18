import { editor, bindEditor, validateRecipe } from './recipe-editor.mjs'
import { recipePlan, recipes, foods, foodDetail, devices, methods } from './recipes.mjs'
import { scoreMeal } from '../engine/meal.mjs'
import { comparePlans } from '../engine/compare.mjs'
import { scoreCard } from './score.mjs'
import { meal, esc } from './view.mjs'
import { plate, bindPlate, ricePlan, validatePlate } from './chapters/rice.mjs'
import { state, save } from './store.mjs'

const empty = () => ({ group: 0, grams: {}, device: 0, method: 0, lesson: false, preset: null, pick: null })
const makePlan = a => a.lesson ? ricePlan(a) : recipePlan(a)
const problemFor = a => a.lesson && Object.keys(a.grams).length ? validatePlate(a) : validateRecipe(a)
const fmt = value => value == null ? '未知' : +value.toFixed(2)
const range = values => values.map(v => v.toFixed(2)).join('～')

function basis(a, plan) {
  if (a.lesson) return ''
  const { time, costs, wash } = plan.days[0].meals[0].burden
  const kinds = { auto: '自动等待', watch: '看守', intermittent: '间歇', active: '动手' }
  return `<details><summary>食材依据与制作估算</summary>
    <p>午餐 1 人份，占全天 1/3，目标 650 kcal。沿用第七章搭配练习，配齐谷薯与鱼禽肉蛋奶或大豆才按完整午餐试算。调味品不凑种数。按实吃可食部估算，未校正烹调损失，按总碳水减纤维估算可利用碳水。</p>
    <p>历史监测价按实吃克数除以食部比例还原毛重，非今日报价。食部参考 USDA SR28，鲤鱼参考《中国食物成分表》。巴氏奶与无糖酸奶按全脂奶密度近似折算。</p>
    ${Object.keys(a.grams).map((id, i) => `<details><summary>${foods[id].name} · 毛重 ${fmt(costs[i].grossG)} g · ${(costs[i].price * costs[i].grossG / 1000).toFixed(2)} 元</summary>${foodDetail(id)}</details>`).join('')}
    <p>${devices[a.device].name} · ${methods[a.method]}。${time.map(t => (t.task === 'wash' ? '清洗' : kinds[t.kind]) + ' ' + fmt(t.minutes) + ' 分钟').join('，')}。洗具含${wash.items.join('、')}。</p>
    <p>2026 年 12 月 18 日练习设定，参考第 5 节 3 分钟动手、40 分钟自动等待和第七章费用。按备齐原料、顺路采购，选餐装锅收尾共 3 分钟，非调味品每种加 0.5 分钟，手工面点另加 10 分钟。设备操作另加 ${devices[a.device].extraMin} 分钟，分盘或装盒再加 1 分钟，每件洗具 0.4 分钟。分盒后另计 5 分钟自动复热等待。</p>
    <p>能源、耗材和设备摊销合计按每份 0.40 元，燃气加 0.20 元，分盘加 0.10 元或复热加 0.20 元。本餐合计 ${costs.at(-1).yuan.toFixed(2)} 元杂费。储存空间、替代品和容错待核实。等待时间仅用于比较负担，请按实际食材及设备另行确认熟制与储存安全。</p>
  </details>`
}

function card(a, plan, result, title) {
  const m = result.metrics
  const minutes = n => n == null ? '未知' : fmt(n) + ' 分钟'
  const stats = m ? `<p>${m.costYuan.toFixed(2)} 元，主动 ${minutes(m.activeMin)}，折算 ${fmt(m.weightedMin)} 分钟，最长操作 ${minutes(m.longestMin)}，清洗 ${m.washCount} 件。</p>` : ''
  return scoreCard(result, title) + stats + basis(a, plan)
}

function calculate(root, a, original) {
  const live = root.querySelector('.live')
  const summary = root.querySelector('.tally')
  const problem = problemFor(a)
  const plan = !problem && makePlan(a)
  const score = plan && scoreMeal(plan)
  root.querySelector('.jump').disabled = !score?.ok
  root.querySelector('.keep').disabled = !score?.ok
  if (!score?.ok) {
    summary.textContent = problem || score.errors.map(e => e.reason).join('、')
    live.replaceChildren()
    return
  }
  const status = { pass: '通过', pending: '待验证', reject: '淘汰' }[score.status]
  summary.textContent = `本餐 ${fmt(score.contribution.energy)} kcal · ${score.contributionOnly ? '请补齐主食与蛋白质来源' : status + ' · ' + score.displayTotal + ' 分'}`
  const base = original && makePlan(original)
  if (!base || base.id === plan.id) {
    live.innerHTML = card(a, plan, score, base ? '原版' : '当前餐盘')
    return
  }
  const c = comparePlans([base, plan])
  if (!c.ok) {
    live.textContent = c.errors.map(e => e.reason).join('、')
    return
  }
  const { delta, reason } = c.base.pairs[0]
  live.innerHTML = `<h2>原版与改版</h2>
    ${delta ? `<b>改版减原版 · 分差 ${range(delta.total)}</b>` : ''}
    <p>${esc(reason)} 改味或更换复热方式后，核实安全并重新试吃。</p>
    ${delta ? `<details><summary>涨价和变慢各 20% 的总分变化</summary>
      ${[['price','食材涨价'], ['slow','主动变慢'], ['both','同时发生']].map(([key, name]) =>
        `<p>${name} · 原版 ${c[key].results[0].displayTotal}，改版 ${c[key].results[1].displayTotal}。</p>`).join('')}
    </details>` : ''}
    <div class="grid"><div>${card(original, base, c.base.results[0], '原版')}</div>
    <div>${card(a, plan, score, '改版')}</div></div>`
}

export function sandbox(root) {
  const s = state.sandbox ??= { current: empty(), original: null, history: [] }
  function change(patch, redraw = true, original = s.original) {
    if (patch.grams || patch.device != null || patch.method != null || patch.serving != null) {
      s.history.push({ current: s.current, original: s.original })
      if (s.history.length > 30) s.history.shift()
    }
    s.current = { ...s.current, ...patch }
    s.original = original
    save()
    if (redraw) render()
    else update()
  }
  function update() {
    root.querySelector('.undo').disabled = !s.history.length
    calculate(root, s.current, s.original)
  }
  function render() {
    const a = s.current
    root.innerHTML = `<section class="sheet sandbox">
      <div class="sand-menu"><h1>自由沙盒</h1><button class="book">预设食谱</button><button class="empty">空盘重搭</button></div>
      <div class="presets" hidden>
        <button class="lesson">${meal(0)}第七章 · 例一焖饭</button>${recipes.map((r, i) =>
        `<button data-preset="${i}">${meal(r.image)}${r.name}</button>`).join('')}</div>
      ${a.preset != null ? `<p><b>起始食谱 · ${recipes[a.preset].name}</b>　${recipes[a.preset].detail}</p>` : ''}
      <div class="running"><b class="tally" aria-live="polite"></b><button class="undo">撤销</button><button class="jump">看结果</button></div>
      ${a.lesson ? '<b>第七章配方 · 固定调味包，限本关卡牌</b>' + plate(a) : editor(a)}
      <div class="sand-menu"><button class="keep">保留为原版</button><button class="restore" ${s.original ? '' : 'disabled'}>恢复原版</button></div>
      <div class="live"></div></section>`
    if (a.lesson) bindPlate(root, a, change)
    else bindEditor(root, a, change)
    root.querySelector('.book').onclick = () => root.querySelector('.presets').toggleAttribute('hidden')
    root.querySelector('.empty').onclick = () => change(empty(), true, null)
    root.querySelector('.lesson').onclick = () => {
      const copy = { ...empty(), lesson: true, serving: 0, grams: { rice: 90, chicken: 100, carrot: 90, broccoli: 90 } }
      change(copy, true, copy)
      window.scrollTo(0, 0)
    }
    for (const b of root.querySelectorAll('[data-preset]')) b.onclick = () => {
      const preset = +b.dataset.preset
      const { grams, device, method } = recipes[preset]
      const copy = { ...empty(), grams, device, method, preset }
      change(copy, true, copy)
      window.scrollTo(0, 0)
    }
    root.querySelector('.undo').onclick = () => {
      Object.assign(s, s.history.pop())
      save()
      render()
    }
    root.querySelector('.keep').onclick = () => change(a, true, a)
    root.querySelector('.restore').onclick = () => change(s.original)
    root.querySelector('.jump').onclick = () => root.querySelector('.live').scrollIntoView()
    update()
  }
  render()
}
