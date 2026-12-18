import { timeScore, costScore, scoreBurden } from '../engine/burden.mjs'
import { coefficients } from '../engine/burden-input.mjs'
import { curveChart, nutrientCurves, nutrientScore } from './curves.mjs'
import { lunch } from './lunch.mjs'
import { icon } from './view.mjs'

const waits = { auto: '自动等待', watch: '看守', intermittent: '偶尔干预', free: '不占时' }
const { timeNodes, costNodes } = scoreBurden(lunch()).trace.find(row => row.timeNodes)
const curves = [
  ...nutrientCurves.map(curve => ({
    ...curve, section: '4.2', score: value => nutrientScore(curve.key, value)
  })),
  { key: 'time', name: '时间', label: '折算时间', unit: '分钟', limit: 15, score: timeScore, nodes: timeNodes,
    section: '5.1、5.2、8', formula: '两段先后发生。并行时各段只取最高系数，必要看守不能省。' },
  { key: 'cost', name: '成本', label: '日均成本', unit: '元', limit: 20, score: costScore, nodes: costNodes,
    max: 60, step: 0.5, section: '5.1', formula: '周总成本 ÷ 7。单餐用实际每份成本 ÷ 计划份额查表。' }
]

function interpolation(nodes, value, unit) {
  const i = nodes.findIndex(([x]) => value <= x)
  if (i < 0) return `超过 ${nodes.at(-1)[0]} ${unit}，本项最低 0 分`
  const [b, q] = nodes[i]
  if (i === 0 || value === b) return `${value} ${unit} 对应节点 ${b} ${unit}，得 ${q} 分`
  const [a, p] = nodes[i - 1]
  return `${p} ＋（${q} − ${p}）×（${value} − ${a}）÷（${b} − ${a}）`
}

function slider(key, name, value, max, step, unit) {
  return `<label>${name}<output>${value} ${unit}</output>
    <input name="${key}" type="range" aria-label="${name}" min="0" max="${max}" step="${step}" value="${value}"></label>`
}

function choices(options, selected) {
  return `<div class="choices">${Object.entries(options).map(([key, name]) =>
    `<button value="${key}" aria-pressed="${key === selected}">${name}</button>`
  ).join('')}</div>`
}

export function laboratory(root) {
  const values = { fiber: 20, sodium: 2200, fat: 25, active: 3, wait: 40, cost: 15 }
  let kind = 'auto', scope = 'lunch'
  function show(curve) {
    const { key, label, score, limit, formula, section, max, step, unit, nodes } = curve
    const time = key === 'time'
    root.innerHTML = `<section class="laboratory">
      <h1>${icon('lab')}公式实验室</h1>
      ${choices(Object.fromEntries(curves.map(c => [c.key, c.name])), key)}
      <div class="curve-grid">
        <div><b>${time ? '等效日均' : '全天'} · ${label}</b><output aria-live="polite"></output><div class="plot"></div>
          ${time ? '<p class="calculation"></p>' : ''}</div>
        <div>
          ${time ? `${choices({ lunch: '按午餐 1/3', day: '按全天' }, scope)}
            ${slider('active', '动手', values.active, 30, 1, unit)}
            ${slider('wait', '等待', values.wait, 60, 1, unit)}
            ${choices(waits, kind)}` : slider(key, label, values[key], max, step, unit)}
          <small>第 ${section} 节 · ${curve.name}</small>
          <p>${formula}</p>
          <p class="derivation"></p>
        </div>
      </div>
      <button data-go="rules">回查图鉴</button>
    </section>`
    for (const button of root.querySelectorAll('.choices button')) {
      button.onclick = () => {
        const choice = button.value
        if (Object.hasOwn(waits, choice)) kind = choice
        if (['day', 'lunch'].includes(choice)) scope = choice
        show(curves.find(c => c.key === choice) ?? curve)
      }
    }
    function update() {
      let value = values[key]
      if (time) {
        const { active, wait } = values
        const plan = lunch()
        if (scope === 'day') plan.share = 1
        plan.days[0].meals[0].burden.time = [{ kind: 'active', minutes: active }, { kind, minutes: wait }]
        const { metrics, scores } = scoreBurden(plan)
        value = +(metrics.weightedMin / plan.share).toFixed(1)
        root.querySelector('.calculation').innerHTML = `折算 ${metrics.weightedMin} 分钟 · ${active} ＋ ${wait} × ${coefficients[kind]} ＝ ${metrics.weightedMin} 分钟
          <br>${scope === 'day' ? '' : '除以 1/3，'}等效日均 ${value} 分钟
          <br><b>便利 ${scores.convenience[0].toFixed(2)} / 25 分</b>
          <small>时间分另加操作 3、采购储存 3、决策 2 分。</small>`
      }
      let plot = curve
      if (nodes) {
        const end = Math.max(max ?? 50, Math.ceil(value / 10) * 10)
        const points = [0, ...nodes.map(([x]) => x), end]
        const ticks = end > 90 ? [0, 20, 45, end] : end > 50 ? [0, 10, 20, 30, 45, end] : points
        plot = { ...curve, max: end, points, ticks: time ? ticks : points }
      }
      const result = score(value).toFixed(2)
      root.querySelector('output').textContent = `${result} / ${limit} 分`
      root.querySelector('.plot').innerHTML = curveChart(plot, value, score)
      root.querySelector('.derivation').textContent = nodes
        ? `节点间按直线计分。${interpolation(nodes, value, unit)}。`
        : key === 'fat' ? `按全天 1950 kcal，${value}% × 1950 ÷ 9 ≈ ${(value * 1950 / 900).toFixed(2)} g 脂肪。`
        : `代入 ${value} ${unit}，得 ${result} 分。各项独立封顶。`
    }
    for (const input of root.querySelectorAll('input')) {
      input.oninput = () => {
        values[input.name] = input.valueAsNumber
        input.previousElementSibling.textContent = input.value + ' ' + unit
        update()
      }
    }
    update()
  }
  show(curves[0])
}
