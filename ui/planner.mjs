import { state, save } from './store.mjs'
import { esc, cat } from './view.mjs'
import { goals, slots, safety, review, checks, amounts, sources, prices, gaps, productInfo, recipeSlots, labelInfo } from './personal.mjs'
import { bindWeekDrag, weekReport } from './week.mjs'
import { scoreCard } from './score.mjs'
import { scoreWeek } from '../engine/week.mjs'
import { comparison } from './week-comparison.mjs'
import { comparePlans } from '../engine/compare.mjs'
import { newWeek, dateAt, plan, error, extra, ingredients, ranges } from './week-plan.mjs'
import { foods } from './recipes.mjs'
import { units } from '../engine/nutrition-reference.mjs'

export { validWeeks } from './week-plan.mjs'

const dayLabel = rows => !rows ? '缺记' : rows.length ? rows.length + ' 餐' : '零摄入'

export function planner(root) {
  const weeks = state.weeks ?? []
  const records = state.meals ?? []
  const label = n => '第 ' + n + ' 版 · ' + records[n - 1].name
  const versions = Object.fromEntries(records.map((r, i) => [i + 1, label(i + 1) + ' · ' + slots[r.slot]]))
  const pick = { version: String(records.length) }
  function batchInfo(a, i) {
    const used = a.days.flat().filter(r => +r?.batch === i + 1).reduce((sum, r) => sum + +r.portions, 0)
    const batch = a.batches[i]
    const charges = a.days.flat().some(row => +row?.batch === i + 1 && row.charge === 'add')
    return `第 ${i + 1} 批 · 本周 ${+used.toFixed(4)} 份／整批实吃 ${+batch.total} 份 · 负担取自${esc(label(batch.source))} · 安全${safety[batch.safety]}${charges ? '。复热动手与清洗等额外负担另计。' : ''}`
  }
  let actions, inputs
  function button(text, run, attrs = '') {
    return `<button data-action="${actions.push(run) - 1}" ${attrs}>${esc(text)}</button>`
  }
  function field(row, key, label, type = 'number', change, unit = '') {
    const attributes = `data-input="${inputs.push({ row, key, change }) - 1}" aria-label="${esc(label)}"`
    return `<label>${esc(label)}${unit}${typeof type === 'object'
      ? `<select ${attributes}>${Object.entries(type).map(([k, text]) =>
        `<option value="${esc(k)}" ${k === row[key] ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select>`
      : `<input ${attributes} type="${type}" value="${esc(row[key] ?? '')}" step="any">`}</label>`
  }
  function show(title, content, top = true) {
    actions = []
    inputs = []
    root.innerHTML = `<section class="sheet personal"><header class="sand-menu"><h1>${esc(title)}</h1>
      <button data-go="table">回餐桌</button></header>${content()}</section>`
    for (const b of root.querySelectorAll('[data-action]')) b.onclick = actions[b.dataset.action]
    for (const input of root.querySelectorAll('[data-input]')) {
      const { row, key, change } = inputs[input.dataset.input]
      input.oninput = () => {
        const alert = root.querySelector('[role=alert]')
        if (alert) alert.textContent = ''
        const a = state.weekDraft
        if (a && row[key] !== input.value) {
          if (key === 'source') row.safety = 'pending'
          if (row === a && ['target', 'goal'].includes(key) || Object.values(a.labels).includes(row)) {
            a.review = 'pending'
            const index = inputs.findIndex(field => field.key === 'review')
            root.querySelector(`[data-input="${index}"]`).value = a.review
          }
        }
        row[key] = input.value
        save()
      }
      if (change) input.onchange = change
    }
    if (top) window.scrollTo(0, 0)
  }
  function sourceCard(id, stats) {
    const n = +id.slice(1)
    const r = records[n - 1]
    return `<article class="receipt"><h3>${esc(label(n))}</h3>
      <p>${r.method === 2 ? '复热' : '现做'} · 本人实测口味${stats?.taste == null ? '未知' : '均值 ' + +stats.taste.toFixed(2)}，
        观察 ${stats?.observedDays ?? 0} 天，最低 ${stats?.minimumTaste ?? '未知'}。安全${safety[r.safety]}。</p>
      <p>${r.product ? esc(productInfo(r.product)) :
        '用量 · ' + amounts[r.amount] + '，营养按 USDA 食材档案及补录标签估算。'}</p>
      ${labelInfo(r).map(text => `<small>${esc(text)}</small>`).join('')}
      ${Object.entries(r.receipts).map(([key, bill]) =>
        `<small>${foods[key].name} · ${r.amount === 'unknown' ? '未知' : +r.grams[key] + ' g'} · ${esc(bill.date || '日期未填')} · ${prices[bill.kind]}</small>`).join('')}
      <p>${sources.bills[r.bills]} · ${sources.clock[r.clock]} · ${sources.clean[r.clean]}</p></article>`
  }
  function open(a) {
    const result = scoreWeek(plan(a, records))
    const n = weeks.indexOf(a) + 1
    function revise() {
      state.weekDraft = { ...structuredClone(a), parent: n, name: a.name + ' · 改版' }
      save()
      edit()
    }
    show(a.name, () => `<p>${esc(a.date)} 起 · ${goals[a.goal]} · ${+a.target} kcal／日</p>
      ${a.batches.map((b, i) => `<p>${batchInfo(a, i)}</p>`).join('')}
      ${scoreCard(result, '周方案评分')}
      <p>全周营养风险 · ${review[a.review]}。采购与储存 · ${checks.procurement.map((name, i) =>
        name + '（' + ({ yes: '符合', no: '不符合' }[a.procurement[i]] ?? '未知') + '）').join('、')}。</p>
      ${ingredients(a, records).map(id => {
        const entries = gaps(id).filter(([k]) => a.labels[id]?.[k])
        return entries.length ? `<small>${foods[id].name} · 标签补录 · 每 100 g · ${entries.map(([k, name]) =>
          name + ' ' + +a.labels[id][k] + ' ' + units[k]).join('、')}</small>` : ''
      }).join('')}
      ${Object.entries(ranges).map(([key, name]) => a[key].some(Boolean)
        ? `<small>${name}复测范围 · ${a[key].map(Number).join('～')} ${key === 'costYuan' ? '元' : '分钟'}</small>` : '').join('')}
      <details><summary>每日实吃版本与份量</summary>
        ${a.days.map((items, i) => `<h3>${dateAt(a, i)} · ${dayLabel(items)}</h3>
        ${items?.map(row => `<p>${slots[row.slot]} · ${esc(label(row.version))} · ${row.batch ? '第 ' + +row.batch + ' 批 ' + +row.portions + ' 份' : +records[row.version - 1].portions + ' 份'}</p>`).join('') ?? ''}`).join('')}
        ${Object.entries(result.versions).map(([id, stats]) => sourceCard(id, stats)).join('')}
      </details>
      ${weekReport(result)}
      <div class="actions">${button('回周计划', list)}
        ${state.weekDraft ? '已有周草稿' : button('编辑并保留原版', revise)}</div>`)
  }
  function edit(day = 0, top = true) {
    const a = state.weekDraft
    const refresh = () => edit(day, false)
    const update = () => { save(); refresh() }
    const rows = a.days[day]
    function add(i) {
      const version = +pick.version
      const record = records[version - 1]
      a.review = 'pending'
      a.days[i] ??= []
      a.days[i].push({ version, slot: record.slot, wash: '', batch: '', portions: record.portions, charge: '' })
      save()
      edit(i, false)
    }
    const batches = Object.fromEntries(a.batches.map((b, i) => [i + 1, '第 ' + (i + 1) + ' 批']))
    function batchCard(batch, i) {
      const n = i + 1
      return `<article class="receipt"><h3>第 ${n} 批</h3>
        <p>在餐桌单独登记整批的小票、计时、操作和洗具，在此引用其负担。营养与试吃仍按日历中的实吃版本，跨周只分摊本周吃掉的份数。</p>
        <div class="meal-fields">${field(batch, 'source', '整批负担记录 ' + n, versions, refresh)}
        ${field(batch, 'total', '整批实吃份数 ' + n)}${field(batch, 'safety', '储存与复热安全 ' + n, safety)}</div>
        ${button('移除第 ' + n + ' 批', () => {
          a.batches.splice(i, 1)
          for (const r of a.days.flat()) {
            if (+r?.batch === n) r.batch = ''
            if (+r?.batch > n) r.batch = String(+r.batch - 1)
          }
          update()
        })}</article>`
    }
    function entry(row, j) {
      const n = j + 1
      const r = records[row.version - 1]
      const choices = r.product ? { [r.slot]: slots[r.slot] } : recipeSlots(row.slot)
      return `<article class="receipt"><div class="sand-menu"><b>${n} · ${esc(label(row.version))}</b>
        ${button('移除第 ' + n + ' 餐', () => {
          a.review = 'pending'
          rows.splice(j, 1)
          if (!rows.length) a.days[day] = null
          update()
        })}</div>
        <small>${r.method === 2 ? '复热' : '现做'} · 实吃 ${+r.portions} 份 · 计划份额 ${r.denominator ? +r.numerator + '/' + +r.denominator : '未指定'}</small>
        <div class="meal-fields">${field(row, 'slot', '餐次 ' + n, choices, refresh)}
          ${extra(row.slot) ? field(row, 'wash', '清洗归属 ' + n, { '': '待核实', before: '上一顿正餐', after: '下一顿正餐' }) : ''}
          ${a.batches.length ? field(row, 'batch', '所属批次 ' + n, { '': '单独制作', ...batches }, refresh) : ''}
          ${row.batch ? field(row, 'portions', '本餐消耗批次份数 ' + n) +
            field(row, 'charge', '当餐额外负担 ' + n, { '': '请选择', none: '无额外费用、用时和清洗', add: '另计单餐所记负担' }) : ''}
        </div>${row.batch ? '<p>批次份数仅分摊负担。实吃克数以单餐为准，复热等另计时，单餐只记额外负担，勿重复计入共用项。</p>' : ''}</article>`
    }
    function evidence() {
      return `<details><summary>整周证据与复核</summary>
        <p>先核对全周记录，存疑时保持待复核。补记或改版后请重新确认。</p>
        <div class="meal-fields">${field(a, 'review', '长期营养风险', review)}
        ${checks.procurement.map((name, i) => field(a.procurement, i, name, { '': '未知', yes: '符合', no: '不符合' })).join('')}</div>
        <h3>基准误差 · 元／分钟</h3>
        <p>有小票或计时复测记录才填上下界，覆盖本方案日均值。误差可能逆转名次时标记接近。</p>
        <div class="meal-fields">${Object.entries(ranges).map(([k, name]) =>
          field(a[k], 0, name + '下界') + field(a[k], 1, name + '上界')).join('')}</div>
        <h3>补录缺项 · 每 100 g 同规格产品营养标签</h3>
        <p>仅本周同食材共享，单餐已补录的值优先。未标示留空，确认没有才填 0。</p>
        ${ingredients(a, records).map(id => {
          a.labels[id] ??= {}
          return `<div class="meal-fields">${gaps(id).map(([k, name]) =>
            field(a.labels[id], k, foods[id].name + ' · ' + name, 'number', null, '（' + units[k] + '）')).join('')}</div>`
        }).join('')}</details>`
    }
    function submit() {
      const message = error(a, records)
      if (message) {
        root.querySelector('[role=alert]').textContent = message
        return
      }
      state.weeks = [...weeks, a]
      delete state.weekDraft
      save()
      planner(root)
    }
    show('编排一周', () => `
      <div class="meal-fields">${field(a, 'name', '方案名称', 'text')}${field(a, 'date', '起始日', 'date', refresh)}
        ${field(a, 'goal', '目标阶段', goals)}${field(a, 'target', '日目标（kcal）')}</div>
      <p>按实吃顺序添加，额外进食也带入营养、时间和费用。改份量请在餐桌另存版本。</p>
      ${records.length ? `<div class="meal-fields">${field(pick, 'version', '实吃版本', versions)}
        ${button('加入当天', () => add(day), 'data-carry="meal"')}</div>
        <small>也可拖动「加入当天」到日期格。份额仅供核对，整周按实吃量计算。</small>` : ''}
      <button data-go="table">去餐桌补记单餐</button>
      <div class="week-days">${a.days.map((items, i) => button(dateAt(a, i).slice(8) + '日\n' + dayLabel(items), () => edit(i, false),
        `data-land="${i}" aria-pressed="${i === day}" aria-label="第 ${i + 1} 天 · ${dayLabel(items)}"`)).join('')}</div>
      <h2>${dateAt(a, day)} · ${dayLabel(rows)}</h2>
      ${rows?.map(entry).join('') ?? ''}
      ${rows?.length && a.days.includes(null) ? button('填入其余缺记日', () => {
        a.review = 'pending'
        a.days = a.days.map(items => items ?? structuredClone(rows))
        update()
      }) : ''}
      ${!rows?.length ? button(rows ? '改为缺记' : '确认整日未进食', () => {
        a.review = 'pending'
        a.days[day] = rows ? null : []
        update()
      }) : ''}
      ${a.batches.map(batchCard).join('')}
      ${records.length ? button('添加备餐批次', () => {
        a.batches.push({ total: '', source: pick.version, safety: 'pending' })
        update()
      }) : ''}
      ${evidence()}
      <div class="actions"><strong role="alert"></strong>${button('回周计划', list)}
        ${button('保存一周', submit, 'class="primary"')}</div>`, top)
    bindWeekDrag(root, (_, i) => add(+i))
  }
  function compare() {
    const plans = [...root.querySelectorAll('[data-week]:checked')].map(box => {
      const n = +box.dataset.week
      return { ...plan(weeks[n - 1], records), id: 'W' + n }
    })
    if (!plans.length) {
      root.querySelector('[role=alert]').textContent = '请先选择周方案。'
      return
    }
    const target = { goal: plans[0].goal, kcal: String(plans[0].targetKcal) }
    const scenarios = { base: '基准', price: '食材涨价', slow: '主动变慢', both: '同时发生', takeout: '外购涨价' }
    let c = comparePlans(plans)
    function render(key) {
      show('整周比较', () => `
        <p>初次按原目标分榜。可统一目标，重算所选周方案，保存的原版不变。</p>
        <div class="meal-fields">${field(target, 'goal', '统一阶段', goals)}${field(target, 'kcal', '统一日目标（kcal）')}
          ${button('同批重算', () => {
            if (!(+target.kcal > 0)) {
              root.querySelector('[role=alert]').textContent = '日目标须大于 0。'
              return
            }
            const next = comparePlans(plans.map(p => ({ ...p, goal: target.goal, targetKcal: +target.kcal })))
            if (!next.ok) {
              root.querySelector('[role=alert]').textContent = next.errors[0].reason
              return
            }
            c = next
            render(key)
          })}</div><strong role="alert"></strong>
        <small>不利情景分别增加 20%，等待时间不变。风险提示 · ${esc(c.risks.join('、'))}。</small>
        <div class="choices meal-tabs">${Object.entries(scenarios).filter(([k]) => c[k]).map(([k, title]) =>
          button(title, () => render(k), `aria-pressed="${k === key}"`)).join('')}</div>
        ${comparison(c[key], weeks)}
        <div class="actions">${button('回周计划', list)}</div>`)
    }
    render('base')
  }
  function list() {
    show('周计划', () => `
      <div class="dialog">${cat(1)}<p>把一人实吃的记录排进连续 7 天。缺记保留未知，整天没吃才记零。</p></div>
      <div class="sand-menu">${button(state.weekDraft ? '继续周草稿' : '新建一周', () => {
        state.weekDraft ??= newWeek()
        save()
        edit()
      }, 'class="primary"')}
      ${state.weekDraft ? button('放弃周草稿', () => {
        if (!confirm('放弃当前周草稿？已保存的方案不会改变。')) return
        delete state.weekDraft
        save()
        list()
      }) : ''}</div>
      ${weeks.map((a, i) => `<article class="receipt"><h3>${i + 1} · ${esc(a.name)}</h3>
        <p>${esc(a.date)} 至 ${dateAt(a, 6)} · ${goals[a.goal]} · ${+a.target} kcal／日</p>
        ${a.parent ? `<small>改自 W${a.parent}</small>` : ''}
        <div class="wash-check"><label><input type="checkbox" data-week="${i + 1}">选择周方案 ${i + 1}</label>
        ${button('重开周方案 ' + (i + 1), () => open(a))}</div></article>`).join('')}
      ${weeks.length ? `<div class="actions"><strong role="alert"></strong>${button('比较所选', compare)}</div>` : ''}`)
  }
  list()
}
