import { state, save } from './store.mjs'
import { cat, esc } from './view.mjs'
import { editor, bindEditor } from './recipe-editor.mjs'
import { scoreMeal } from '../engine/meal.mjs'
import { scoreCard } from './score.mjs'
import { foods, devices, methods, foodDetail } from './recipes.mjs'
import { comparePlans } from '../engine/compare.mjs'
import {
  goals, slots, amounts, newRecord, checkRecord, personalPlan, prices, units, extras, timeKinds, difficulties, areas,
  checks, sources, receipt, segment, tasting, storage, thaw, reheat, safety, review, gaps, doseUnits, product, productInfo,
  recipeSlots, labelInfo
} from './personal.mjs'
import { units as nutrientUnits } from '../engine/nutrition-reference.mjs'
import { assessEligibility } from '../engine/eligibility.mjs'

const fmt = n => n == null ? '未知' : +n.toFixed(3)

function summary(r) {
  const m = r.metrics
  const energy = r.contribution.energy
  return `<p>能量 ${fmt(energy)} kcal，蛋白质 ${fmt(r.contribution.protein)} g。</p>
    ${m ? `<p>成本${m.costYuan == null ? '未知' : ' ' + m.costYuan.toFixed(2) + ' 元'}，主动 ${fmt(m.activeMin)} 分钟，折算 ${fmt(m.weightedMin)} 分钟，最长 ${fmt(m.longestMin)} 分钟。清洗 ${fmt(m.washCount)} 件，洗碗 ${fmt(m.washMin)} 分钟。</p>` : ''}`
}

function conversions(a) {
  return Object.entries(a.receipts).map(([id, row]) => {
    if (!row.gross || !row.price || row.kind === 'included') return ''
    const price = +row.price * (row.unit === '元/斤' ? 2 : 1)
    const loss = a.amount === 'unknown' ? '未知' : fmt(row.gross - a.grams[id])
    return `<small>${foods[id].name} · ${+row.gross} g × ${fmt(price)} 元／kg ÷ 1,000 ＝ ${fmt(row.gross * price / 1000)} 元，含损耗 ${loss} g。${prices[row.kind]} · ${esc(row.date)}</small>`
  }).join('')
}

function observation(a, r) {
  const plan = personalPlan(a)
  const v = (r.versions ?? assessEligibility(plan, plan.review).versions)[a.id]
  return `<p>${a.method === 2 ? '复热版' : '现做版'} · 观察 ${v.observedDays ?? 0} 天，实吃 ${v.eatenCount} 次。
    口味均值 ${fmt(v.taste)}，最低 ${fmt(v.minimumTaste)}，饱腹舒适均值 ${fmt(v.comfort)}，
    长期接受${v.acceptance == null ? '未知' : '均值 ' + fmt(v.acceptance)}。</p>`
}

const pages = ['单餐', '配方', '小票', '制作', '试吃']

function edit(root, a, page = 0) {
  const fields = []
  function field(row, key, label, type = 'number', unit = '') {
    const index = fields.push([row, key]) - 1
    const value = row[key] ?? ''
    const props = `data-field="${index}" aria-label="${label}"`
    return `<label>${label}${unit}${typeof type === 'object'
      ? `<select ${props}>${Object.entries(type).map(([k, text]) =>
        `<option value="${k}" ${k === value ? 'selected' : ''}>${text}</option>`).join('')}</select>`
      : `<input ${props} type="${type}" value="${esc(value)}" ${type === 'number' ? 'inputmode="decimal" step="any"' : ''}>`}</label>`
  }
  const input = (...args) => field(a, ...args)
  function content() {
    if (page === 0) return `<p>按一人实吃量填。日期、餐次与目标用于本次比较，减脂期暂用 1,950 kcal，维持期可改为 2,150 kcal。</p>
      <div class="meal-fields">${input('name', '食谱名称', 'text')}${input('date', '记录日期', 'date')}
      ${input('slot', '餐次', Object.keys(a.grams).length ? recipeSlots(a.slot) : slots)}${input('portions', '实吃份数')}${input('goal', '目标阶段', goals)}${input('target', '日目标（kcal）')}
      ${input('numerator', '份额分子')}${input('denominator', '份额分母')}</div>
      <small>计划份额按分子 ÷ 分母。两栏都空时仅为比较暂用 1/3。非完整一餐请选配菜或加餐等，只看贡献与缺口。</small>`
    if (page === 1 && a.product) return `<h2>${slots[a.slot]} · 按产品标签核算</h2>
      <p>实吃剂量填本人实际用量。标签基数和实吃剂量使用同一单位，例如每片填 1，每百毫升填 100。</p>
      <div class="meal-fields">${field(a.product, 'unit', '剂量单位', doseUnits)}
        ${field(a.product, 'per', '标签基数')}${field(a.product, 'amount', '实吃剂量')}</div>
      <p>以下填每个标签基数的营养含量。未标示留空，确认没有才填 0。</p>
      <div class="meal-fields">${gaps().map(([k, name]) =>
        field(a.product.nutrients, k, '标签 · ' + name, 'number', '（' + nutrientUnits[k] + '）')).join('')}</div>`
    if (page === 1) return `<div class="meal-fields">${input('amount', '用量依据', amounts)}</div>
      <p>录入本次实际吃下的可食生重或成品克数。请核对入盘初值，用量依据未知时不计作实测。营养按食材档案估算。</p>
      <small>修改克数、食材、做法、设备、调味或储存复热条件都会清空草稿中的试吃和复核。请先保存原版。</small>
      ${editor(a)}<div class="meal-fields">${input('flavor', '调味与做法说明', 'text')}
      ${a.method === 2 ? input('storage', '储存方式', storage) + input('temperature', '储存温度（℃）') +
        input('hours', '储存时长（小时）') + input('thaw', '解冻方式', thaw) +
        input('reheat', '复热方式', reheat) + input('duration', '复热时长（分钟）') : ''}</div>
      <small>${a.method === 2 ? '储存与复热条件按本人记录填，复热动手与等待另记入制作时段。' : '现做即食。储存后再吃请选分盒复热。'}</small>
      <details><summary>补录营养标签</summary>
        <p>按每 100 g 同规格产品的标签补录缺项，按实吃克数估算。未标示留空，确认没有才填 0。</p>
        ${Object.keys(a.grams).map(id => {
          a.labels ??= {}
          a.labels[id] ??= {}
          return `<div class="meal-fields">${gaps(id).map(([k, name]) =>
            field(a.labels[id], k, foods[id].name + ' · ' + name, 'number', '（' + nutrientUnits[k] + '）')).join('')}</div>`
        }).join('')}</details>`
    if (page === 2) return `<p>每份按耗用毛重算钱，扣除可用库存，保留骨皮等损耗。熟重另记，对照同批生熟称重折回配方中的可食生重。液体须先按实际密度换算为质量单价。</p>
      ${Object.entries(a.receipts).map(([id, row]) => {
        const { name, profile } = foods[id]
        return `<article class="receipt"><h3>${name} · 可食${profile.state === 'ready' ? '成品' : '生重'} ${esc(a.grams[id])} g</h3>
          <div class="meal-fields">${field(row, 'kind', name + '价格来源', prices)}${field(row, 'date', name + '价格日期', 'date')}
          ${field(row, 'gross', name + '耗用毛重（g）')}${field(row, 'price', name + '单价')}${field(row, 'unit', name + '单价单位', units)}
          ${profile.state === 'ready' ? '' : field(row, 'cooked', name + '熟重（g）')}</div></article>`
      }).join('') || (a.product ? '<p>按实吃剂量在下方补充剂或其他费用栏记账。</p>' : '<p>先到配方放入食材。</p>')}
      <h2>其他费用与设备</h2><p>选定账单来源即确认以下未列费用为零。已计入毛重的损耗或餐费内含支出勿重复。</p>
      <div class="meal-fields">${input('bills', '其他费用', sources.bills)}
      ${Object.entries(extras).map(([k, name]) => field(a.extra, k, name + '（元）')).join('')}
      ${input('price', '设备购置价（元）')}${input('lifetime', '预计总次数')}${input('uses', '本次使用次数')}</div>`
    if (page === 3) return `<h2>分段计时</h2>
      <p>改配方后，原计时与清洗只留作参考。请核对明细并重选来源，来源未知时不采用这些数字。</p>
      <p>每段按分钟记，起点留空顺接，填起点可重叠。专程采购计全程，顺路只计额外时间。确认来源后无时段表示用时为零。</p>
      <div class="meal-fields">${input('clock', '计时来源', sources.clock)}</div>
      ${a.times.map((row, i) => {
        const n = '第 ' + (i + 1) + ' 段'
        return `<div class="meal-fields">${field(row, 'kind', n + '类型', timeKinds)}
          ${field(row, 'start', n + '起点')}${field(row, 'minutes', n + '分钟')}<button data-drop="${i}">删除${n}</button></div>`
      }).join('')}
      <button data-add>添加时段</button>
      <h2>清洗明细</h2><p>用顿号分隔，同名只算一次，重复洗请编号。选定来源即确认未列项为无。洗碗分钟填在计时里。</p>
      <div class="meal-fields">${input('clean', '清洗来源', sources.clean)}${input('tools', '洗具清单', 'text')}</div>
      <div class="wash-check">${Object.entries({ ...difficulties, ...areas }).map(([k, text]) =>
        `<label><input type="checkbox" data-wash="${k}" ${a.wash[k] ? 'checked' : ''}>${text}</label>`).join('')}</div>
      <details><summary>操作、采购与决策核对</summary><div class="meal-fields">
      ${Object.entries(checks).map(([k, labels]) => labels.map((label, i) =>
        field(a[k], i, label, { '': '未知', yes: '符合', no: '不符合' })).join('')).join('')}</div></details>`
    if (page === 4) return `<h2>${a.method === 2 ? '复热版' : '现做版'} · 资格核对</h2>
      <p>检查清洁、生熟分开、彻底煮熟和复热、原料与用水、存放时间和温度。安全不明请暂缓试吃，得分不能证明安全。</p>
      <div class="meal-fields">${input('safety', '食品安全', safety)}${input('review', '本餐明显营养风险', review)}</div>
      <h2>本人试吃 · 每项 0～10 分</h2><p>同版每次只填一行。未知留空。至少跨 7 天且实吃 3 次后再填长期接受。改味或换复热方式请先改配方，重新试吃。</p>
      ${a.tastings.map((t, i) => {
        const n = ' ' + (i + 1)
        return `<article class="receipt"><button data-remove-trial="${i}">删除试吃${n}</button><div class="meal-fields">
          ${field(t, 'date', '试吃日期' + n, 'date')}${field(t, 'taste', '口味' + n)}
          ${field(t, 'comfort', '饱腹舒适' + n)}${field(t, 'acceptance', '长期接受' + n)}</div></article>`
      }).join('')}
      <button data-taste>记录本人试吃</button>`
  }
  root.innerHTML = `<section class="sheet personal">
    <header class="sand-menu"><h1>我的单餐</h1><button data-go="table">回餐桌</button></header>
    <div class="choices meal-tabs">${pages.map((name, i) => `<button aria-pressed="${i === page}" data-page="${i}">${name}</button>`).join('')}</div>
    ${content()}
    <div class="actions"><strong role="alert"></strong><button data-score>看结果</button>
    ${page < pages.length - 1 ? `<button class="primary" data-page="${page + 1}">下一步</button>` : ''}</div></section>`
  const draw = () => edit(root, a, page)
  const alert = root.querySelector('[role=alert]')
  root.querySelector('.personal').oninput = () => { alert.textContent = '' }
  const jump = next => {
    edit(root, a, next)
    window.scrollTo(0, 0)
  }
  for (const b of root.querySelectorAll('[data-page]')) b.onclick = () => jump(+b.dataset.page)
  function invalidate() {
    a.safety = a.review = 'pending'
    a.clock = a.clean = 'unknown'
    a.tastings = []
  }
  for (const f of root.querySelectorAll('[data-field]')) f.oninput = () => {
    const [row, key] = fields[f.dataset.field]
    if (row[key] !== f.value) {
      if (key === 'slot') {
        if (a.product || ['drink', 'supplement'].includes(f.value)) invalidate()
        if (!Object.keys(a.grams).length && ['drink', 'supplement'].includes(f.value)) {
          a.product = product(f.value)
        } else delete a.product
        a.review = 'pending'
      } else if (row === a.product) invalidate()
      else if (row !== a && page === 1 || ['amount', 'target', 'goal'].includes(key)) a.review = 'pending'
      else if (page === 1) invalidate()
    }
    row[key] = f.value
    save()
  }
  if (page === 1 && !a.product) bindEditor(root, a, (patch, redraw = true) => {
    if (patch.grams || ['device', 'method'].some(k => k in patch && patch[k] !== a[k])) invalidate()
    if (patch.grams && patch.pick != null) a.amount = 'unknown'
    Object.assign(a, patch)
    if (patch.grams) a.receipts = Object.fromEntries(Object.keys(a.grams).map(id => [id, a.receipts[id] ?? receipt()]))
    if (patch.grams && a.labels) for (const id of Object.keys(a.labels)) if (!(id in a.grams)) delete a.labels[id]
    save()
    if (redraw) draw()
  })
  if (page === 4) {
    root.querySelector('[data-taste]').onclick = () => {
      a.tastings.push(tasting(a.date))
      save()
      draw()
    }
    for (const b of root.querySelectorAll('[data-remove-trial]')) b.onclick = () => {
      a.tastings.splice(+b.dataset.removeTrial, 1)
      save()
      draw()
    }
  }
  if (page === 3) {
    root.querySelector('[data-add]').onclick = () => {
      a.times.push(segment())
      save()
      draw()
    }
    for (const b of root.querySelectorAll('[data-drop]')) b.onclick = () => {
      a.times.splice(+b.dataset.drop, 1)
      save()
      draw()
    }
    for (const f of root.querySelectorAll('[data-wash]')) f.onchange = () => {
      a.wash[f.dataset.wash] = f.checked
      save()
    }
  }
  root.querySelector('[data-score]').onclick = () => {
    const error = checkRecord(a)
    const r = !error && scoreMeal(personalPlan(a))
    if (!r?.ok) {
      alert.textContent = '退回核实 · ' + (error || r.errors[0].reason)
      return
    }
    root.innerHTML = `<section class="sheet personal">${report(a, r, '单餐结果')}
      <div class="actions"><button data-back>继续编辑</button><button class="primary" data-save>保存单餐</button></div></section>`
    root.querySelector('[data-back]').onclick = () => jump(page)
    root.querySelector('[data-save]').onclick = () => {
      state.meals ??= []
      state.meals.push(a)
      delete state.mealDraft
      save()
      table(root)
      window.scrollTo(0, 0)
    }
    window.scrollTo(0, 0)
  }
}

const number = a => +a.id.slice(1)
const label = a => '第 ' + number(a) + ' 版 · ' + esc(a.name)

function report(a, r, title) {
  const share = a.denominator ? +a.numerator + '/' + +a.denominator : '未知，暂用 1/3'
  return `<h2>${title} · ${label(a)}</h2>
    <p>${esc(a.date)} · ${slots[a.slot]} · ${a.product ? esc(productInfo(a.product)) : methods[a.method] + ' · ' + devices[a.device].name}<br>
    ${goals[a.goal]} · ${+a.target} kcal／日，实吃 ${+a.portions} 份，计划份额 ${share}。</p>
    ${summary(r)}${conversions(a)}${observation(a, r)}${scoreCard(r, '五项与资格')}
    <details><summary>食谱、来源与核算口径</summary>
      ${a.product ? '<p>本人实吃记录，按产品营养标签估算。</p>' :
        `<p>用量 · ${amounts[a.amount]}。营养按 USDA 食材档案和补录标签估算，未校正烹调损失，扣除膳食纤维估算可利用碳水。档案历史价格不计入本餐。</p>`}
      ${labelInfo(a).map(text => `<small>${esc(text)}</small>`).join('')}
      ${Object.entries(a.receipts).map(([id, row]) => `<details><summary>${foods[id].name} · ${a.amount === 'unknown' ? '用量未知' : +a.grams[id] + ' g'}
        ${row.cooked ? ' · 熟重 ' + +row.cooked + ' g' : ''} · ${prices[row.kind]}</summary>${foodDetail(+id)}</details>`).join('')}
      <p>其他费用 · ${sources.bills[a.bills]}。计时 · ${sources.clock[a.clock]}。清洗 · ${sources.clean[a.clean]}。</p>
      ${a.method === 2 ? `<p>储存 · ${storage[a.storage]}，${esc(a.temperature || '未知')} ℃，${esc(a.hours || '未知')} 小时。解冻 · ${thaw[a.thaw]}。复热 · ${reheat[a.reheat]}，${esc(a.duration || '未知')} 分钟。</p>` : ''}
      <p>本人核对 · 安全${safety[a.safety]}，营养风险${review[a.review]}。</p>
      ${a.tastings.map(t => `<p>${esc(t.date)} 本人实测，口味 ${esc(t.taste || '未知')}，饱腹舒适 ${esc(t.comfort || '未知')}，长期接受 ${esc(t.acceptance || '未知')}。</p>`).join('')}
    </details>`
}

function compare(root, before, after) {
  const records = [before, after]
  const c = comparePlans(records.map(personalPlan))
  const { reason, delta, winner } = c.base.pairs[0]
  const scenarios = { price: '食材涨价', slow: '主动变慢', both: '同时发生', takeout: '外购餐涨价' }
  root.innerHTML = `<section class="sheet personal">
    <header class="sand-menu"><h1>食谱改版</h1><button data-go="table">回餐桌</button></header>
    <b>${esc(reason ?? (winner === before.id ? '原版领先' : '改版领先'))}</b>
    ${delta ? `<p>改版减原版 · 分差 ${delta.total.map(n => n.toFixed(2)).join('～')}，
      成本变化 ${fmt(delta.costYuan)} 元，主动 ${fmt(delta.activeMin)} 分钟，折算 ${fmt(delta.weightedMin)} 分钟，
      最长操作 ${fmt(delta.longestMin)} 分钟，清洗 ${fmt(delta.washCount)} 件。</p>
      <details><summary>涨价或变慢 20% 时会怎样？</summary>
        ${Object.entries(scenarios).filter(([k]) => c[k]).map(([k, name]) =>
          `<p>${name} · ${c[k].results.map((r, i) => (i ? '改版 ' : '原版 ') + r.displayTotal +
            '（' + (r.grade ?? '无等级') + '，' + (r.rank ? '第 ' + r.rank + ' 名' : '不入榜') + '）').join('，')}</p>`).join('')}
      </details>` : ''}
    <div class="grid">${records.map((a, i) => `<div>${report(a, c.base.results[i], i ? '改版' : '原版')}
      <p>其余餐缺口 · ${esc(c.base.results[i].gaps.join('、') || '暂无记录')}</p></div>`).join('')}</div></section>`
  window.scrollTo(0, 0)
}

export function table(root) {
  const records = state.meals ?? []
  root.innerHTML = `<section class="sheet personal"><h1>餐桌 · 我的食谱</h1>
    <div class="dialog">${cat(1)}<p>先定一人的实吃量，找齐小票和计时单。没把握的先留空，核实安全后再试吃。</p></div>
    <div class="sand-menu"><button class="primary" data-new>${state.mealDraft ? '继续单餐草稿' : '新建单餐'}</button>
    <button data-go="planner">周计划</button>
    ${state.mealDraft ? '<button data-discard>放弃草稿</button>' : ''}</div>
    ${[...records].reverse().map(a => `<article class="receipt"><h3>${label(a)}</h3>
      <p>${esc(a.date)} · ${slots[a.slot]} · ${methods[a.method]} · ${Object.keys(a.grams).map(id => foods[id].name).join('、')}</p>
      <div class="sand-menu"><button data-open="${number(a)}">重开第 ${number(a)} 版</button>
      ${a.parent ? `<button data-compare="${number(a)}">对比第 ${+a.parent.slice(1)}、${number(a)} 版</button>` : ''}</div></article>`).join('')}</section>`
  if (state.mealDraft) root.querySelector('[data-discard]').onclick = () => {
    if (!confirm('放弃当前单餐草稿？已保存的版本不会改变。')) return
    delete state.mealDraft
    save()
    table(root)
  }
  for (const b of root.querySelectorAll('[data-compare]')) b.onclick = () => {
    const after = records[b.dataset.compare - 1]
    compare(root, records[+after.parent.slice(1) - 1], after)
  }
  for (const b of root.querySelectorAll('[data-open]')) b.onclick = () => {
    const a = records[b.dataset.open - 1]
    root.innerHTML = `<section class="sheet personal">${report(a, scoreMeal(personalPlan(a)), '单餐记录')}
      <div class="actions"><button data-go="table">回餐桌</button>
      ${state.mealDraft ? '<small>请先保存或放弃已有草稿再编辑。</small>' :
        '<button data-edit>编辑并保留原版</button>'}</div></section>`
    window.scrollTo(0, 0)
    if (!state.mealDraft) root.querySelector('[data-edit]').onclick = () => {
      state.mealDraft = { ...structuredClone(a), parent: a.id, id: 'm' + (records.length + 1) }
      save()
      edit(root, state.mealDraft)
      window.scrollTo(0, 0)
    }
  }
  root.querySelector('[data-new]').onclick = () => {
    state.mealDraft ??= newRecord('m' + (records.length + 1))
    save()
    edit(root, state.mealDraft)
  }
}
