import { esc } from './view.mjs'

const fmt = (n, factor = 1) => n == null ? '未知' : +(n * factor).toFixed(2)
const intake = (n, factor) => `${fmt(n.energy, factor)} kcal，蛋白质 ${fmt(n.protein, factor)} g，
  纤维 ${fmt(n.fiber, factor)} g，钠 ${fmt(n.sodium, factor)} mg，钙 ${fmt(n.calcium, factor)} mg`
const workload = (m, factor) => `${fmt(m.costYuan, factor)} 元，主动 ${fmt(m.activeMin, factor)} 分钟，
  折算 ${fmt(m.weightedMin, factor)} 分钟`

export function weekReport({ daily, metrics, average, adoption, structure }) {
  return `<h2>整周复盘</h2>
    <p><b>长期采用</b> · ${esc(adoption)}</p>
    <p><b>全周</b> · ${intake(average, 7)}。<br>${workload(metrics, 7)}，去重 ${fmt(structure.weeklyCount)} 种。</p>
    <p><b>日均</b> · ${intake(average)}。<br>${workload(metrics)}，每顿正餐洗 ${fmt(metrics.washCount)} 件。</p>
    <p>最长备餐动手 ${fmt(metrics.longestMin)} 分钟，30 天约 ${fmt(metrics.monthlyYuan)} 元。</p>
    <div class="grid">${daily.map(day => {
      const date = esc(day.date)
      if (!day.meals) return `<p class="no">${date} · 缺少记录，摄入与负担未知</p>`
      const notes = day.anomalies.join('。').replace(/\d+\.\d{3,}/g, n => fmt(+n))
      return `<section><b>${date} · ${day.meals.length} 餐</b>
        <p>${intake(day.intake)}。<br>${workload(day.metrics)}，洗 ${fmt(day.metrics.washCount)} 件。</p>
        <p class="${notes ? 'no' : 'yes'}">${esc(notes || '已有记录未见异常，仍需核实缺项')}</p></section>`
    }).join('')}</div>`
}

export function bindWeekDrag(root, onDrop) {
  for (const button of root.querySelectorAll('[data-carry]')) {
    let start, target, moved
    button.addEventListener('touchmove', event => {
      if (moved && event.cancelable) event.preventDefault()
    }, { passive: false })
    button.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return
      start = event
      moved = false
      button.setPointerCapture(event.pointerId)
    }
    button.onpointermove = event => {
      if (start?.pointerId !== event.pointerId) return
      const dx = event.clientX - start.clientX
      const dy = event.clientY - start.clientY
      if (!moved && Math.hypot(dx, dy) < 6) return
      moved = true
      button.style.transform = `translate(${dx}px,${dy}px)`
      button.classList.add('week-moving')
      target?.classList.remove('week-target')
      target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-land]')
      target?.classList.add('week-target')
    }
    button.onpointerup = button.onpointercancel = event => {
      if (start?.pointerId !== event.pointerId) return
      start = null
      button.style.transform = ''
      button.classList.remove('week-moving')
      target?.classList.remove('week-target')
      if (target && event.type === 'pointerup') onDrop(button.dataset.carry, target.dataset.land)
      target = null
    }
    button.addEventListener('click', event => {
      if (moved && event.detail) event.stopImmediatePropagation()
    }, true)
  }
}
