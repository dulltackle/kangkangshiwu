import { scoreWeek } from '../../engine/week.mjs'
import { dishes, calendarPlan } from '../../examples/calendar.mjs'
import { scoreCard } from '../score.mjs'
import { meal, esc } from '../view.mjs'
import { bindWeekDrag, weekReport } from '../week.mjs'

const weekdays = [...'一二三四五六日'].map(n => '周' + n)
const date = i => '2026-12-' + (14 + i)
const slots = { breakfast: '早餐', lunch: '午餐', snack: '加餐', dinner: '晚餐' }
const shares = { breakfast: 25, lunch: 35, snack: 5, dinner: 35 }
const menu = {
  oats: ['奶蛋燕麦', 3], fresh: ['现做鸡饭', 0], heated: ['复热焖饭', 0],
  apple: ['苹果', 2], fish: ['青菜鱼饭', 4], tofu: ['豆腐盖饭', 8]
}
const ordered = day => Object.keys(slots).filter(slot => day?.[slot])
const share = day => ordered(day).reduce((sum, slot) => sum + day[slot].percent, 0)
const sodium = day => ordered(day).reduce((sum, slot) => sum + dishes[day[slot].key].nutrition.sodium, 0)
const portions = days => days.filter(day => day?.lunch?.key === 'heated').length
const total = day => (share(day) / 100).toFixed(2)

function score(days) {
  return scoreWeek({
    ...calendarPlan,
    days: days.map((day, i) => ({
      date: date(i),
      meals: day == null ? null : ordered(day).map(slot => {
        const { key, percent } = day[slot]
        return {
          versionId: key, ...dishes[key], id: slot + i, portions: 1, share: percent / 100,
          washTo: slot === 'snack' && day?.[day.washTo] ? day.washTo + i : undefined
        }
      })
    }))
  })
}

function editor(day, selected) {
  if (!day) return '<p class="no">缺少记录 · 点选餐卡补记</p>'
  if (!ordered(day).length) return '<p class="no">已确认整日未进食</p>'
  return `<div class="week-plates">${ordered(day).map(slot => {
    const { key, percent } = day[slot]
    const title = slots[slot]
    return `<div>
      <button data-carry="${slot}" aria-label="移动${title}" aria-pressed="${selected === slot}">
        ↕ ${title} · ${menu[key][0]}</button>
      <button data-less="${slot}" aria-label="减少${title}份额" ${percent <= 5 ? 'disabled' : ''}>−</button>
      <b>${esc(percent)}%</b>
      <button data-more="${slot}" aria-label="增加${title}份额" ${percent >= 100 ? 'disabled' : ''}>＋</button>
      <button data-remove="${slot}" aria-label="移除${title}">移除</button></div>`
  }).join('')}</div>
  ${day.snack ? `<fieldset><legend>加餐果盘归哪餐清洗？</legend><div class="choices">
    ${['lunch', 'dinner'].map(slot => `<button data-wash="${slot}" aria-pressed="${day.washTo === slot}"
      ${day[slot] ? '' : 'disabled'}>${slots[slot]}</button>`).join('')}</div></fieldset>` : ''}
  <p><b>含加餐份额 ${total(day)}</b> · 只改计划比例，每张卡仍吃一份。</p>`
}

function planner({ days, current, selected, flags }) {
  const day = days[current]
  return `<p>12 月 14～20 日，每天排早午晚餐，周内至少一次加餐。沿用分装记录，复热焖饭本周 3 份、下周 1 份。</p>
    <details><summary>记录包 · 每日目标 1,950 kcal</summary>
      <p>上周末整批动手 12 分钟、20 元、6 件，按实吃 4 份分。每次另计复热等动手 1 分钟、0.2 元和 2 件。</p>
      <p>分装冷冻、解冻和彻底复热均已核实安全。复热版加了酱料，还没试吃。其余版本观察 7 天、实吃 3 次，体验依次 8、8、7。微量营养、必需脂肪酸和长期风险尚待核实。</p>
      ${Object.entries(dishes).map(([key, { nutrition: n, burden: b }]) =>
        `<p><b>${menu[key][0]}</b> · ${n.energy} kcal，蛋白质 ${n.protein} g、纤维 ${n.fiber} g、钠 ${n.sodium} mg。
          ${key === 'heated' ? '另计' : ''}${b.costs[0].yuan} 元、动手 ${b.time[0].minutes} 分钟、洗 ${b.wash.items.length} 件。</p>`
      ).join('')}
    </details>
    <p>点餐卡放入当日，或拖到日期替换同餐。点下方餐次再点日期，也可跨天对调。</p>
    <div class="week-menu">${Object.entries(menu).map(([key, [title, image]]) => `
      <button data-carry="${key}" aria-label="${title}">${meal(image)}${title}
        <small>${slots[dishes[key].slot]} · ${dishes[key].nutrition.sodium} mg 钠</small></button>`).join('')}</div>
    <div class="week-days">${days.map((d, i) => `<button data-land="${i}" aria-label="${weekdays[i]}"
      class="${share(d) === 100 ? '' : 'no'}" aria-pressed="${i === current}">${weekdays[i]}
      <small>${d == null ? '缺记' : ordered(d).length ? total(d) : '未吃'}</small></button>`).join('')}</div>
    <h3>${weekdays[current]} · ${date(current)}　<small>复热焖饭 · 本周 ${portions(days)} 份</small></h3>
    ${editor(day, selected)}
    <div class="choices">
      <button id="copy" ${ordered(day).length && days.includes(null) ? '' : 'disabled'}>复制到所有缺记日</button>
      <button id="empty">${day ? '改为缺记' : '确认整日未进食'}</button>
    </div>
    <h2>圈出总钠超过 2,000 mg 的日期</h2>
    <p>逐日核对，含加餐。改餐后请重新检查标记。</p>
    <div class="week-days">${days.map((d, i) => `<button data-flag="${i}" aria-label="标记${weekdays[i]}"
      aria-pressed="${!!flags[i]}">${weekdays[i]}<small>${d ? sodium(d) : '未知'}</small>${flags[i] ? '✓' : '○'}</button>`).join('')}</div>`
}

function bind(root, { days, current, selected, flags }, change) {
  const day = days[current]
  const update = value => change({ days: days.with(current, value), selected: null })
  function place(source, destination) {
    const i = +destination
    const next = { ...days[i] }
    let list = days
    if (Object.hasOwn(menu, source)) {
      const slot = dishes[source].slot
      next[slot] = { key: source, percent: next[slot]?.percent ?? shares[slot] }
    } else if (source && i !== current) {
      const previous = { ...day, [source]: next[source] }
      list = list.with(current, ordered(previous).length ? previous : null)
      next[source] = day[source]
    } else return change({ current: i, selected: null })
    change({ current: i, days: list.with(i, next), selected: null })
  }
  bindWeekDrag(root, place)
  function actions(key, fn) {
    for (const b of root.querySelectorAll('[data-' + key + ']')) b.onclick = () => fn(b.dataset[key])
  }
  actions('land', i => place(selected, i))
  actions('carry', key => Object.hasOwn(menu, key) ? place(key, current) : change({ selected: selected === key ? null : key }))
  actions('flag', i => change({ flags: flags.with(+i, !flags[i]) }))
  actions('wash', slot => update({ ...day, washTo: slot }))
  for (const [key, delta] of [['less', -5], ['more', 5]]) {
    actions(key, slot => update({ ...day, [slot]: { ...day[slot], percent: day[slot].percent + delta } }))
  }
  actions('remove', slot => {
    const next = { ...day }
    delete next[slot]
    update(ordered(next).length ? next : null)
  })
  root.querySelector('#empty').onclick = () => update(day ? null : {})
  root.querySelector('#copy').onclick = () => change({ days: days.map(d => d ?? day), selected: null })
}

export const calendar = {
  title: '自己排一周',
  question: '周历留了一个空格，这一天能算零摄入吗？',
  prediction: ['空白按零算', '先确认有没有吃'], expected: '先确认有没有吃',
  skills: ['营养健康', '清洗便利', '制作便利', '营养健康', '营养健康', '口味与体验'],
  actual: '缺少记录就保留未知。确认整日未进食才按零摄入记录，须标记能量异常。',
  goal: '逐日排满份额，复核批次和钠异常', bonuses: ['识别零摄入', '补长期证据'],
  initial: () => ({ days: Array(7).fill(null), current: 0, flags: Array(7).fill(false) }),
  work: planner, bind,
  fields: [
    { label: '另张记录 · 确认整日未进食', options: ['缺记', '零摄入，能量异常'] },
    { label: '长期采用前先补什么？', options: ['复热版试吃和营养风险复核', '只看日均价格'] }
  ],
  checks(a) {
    const { days, flags } = a
    const bad = days.flatMap((day, i) => {
      if (!day) return [weekdays[i] + ' · 缺少记录']
      if (!ordered(day).length) return [weekdays[i] + ' · 未进食']
      const missing = ['breakfast', 'lunch', 'dinner'].filter(slot => !day[slot]).map(slot => slots[slot])
      return !missing.length && share(day) === 100 ? [] : [weekdays[i] + ' · ' + total(day) + (missing.length ? ' 缺' + missing.join('、') : '')]
    })
    const snacks = days.filter(day => day?.snack)
    const assigned = snacks.filter(day => day[day.washTo]).length
    const count = portions(days)
    const wrong = weekdays.filter((_, i) => flags[i] !== (sodium(days[i]) > 2000))
    return [
      { label: '连续 7 天', ok: !bad.length, value: bad.join('、') || '每天 1.00',
        why: '缺日不能填零，请补齐三餐。全天含加餐必须合计 1，点加减号修正。' },
      { label: '加餐清洗', ok: assigned > 0 && assigned === snacks.length, value: `已归入 ${assigned}／${snacks.length} 次`,
        why: '至少安排一次苹果，给每次果盘指定相邻午餐或晚餐。费用和动手也计入当天。' },
      { label: '复热焖饭', value: `本周 ${count} 份`, ok: count === 3,
        why: '实吃 4 份，下周留 1 份。换掉或补上相应午餐，本周共用负担 15 元、9 分钟、4.5 件，另计每次复热。' },
      { label: '总钠异常', value: weekdays.filter((_, i) => flags[i]).join('、') || '未标记', ok: !bad.length && !wrong.length,
        why: wrong.length ? '重新核对' + wrong.join('、') + '。逐日累加总钠，只圈超过 2,000 mg 的日期。' : '按每日总量核对，日均不能掩盖单日超限。' },
      { label: '另张记录', ok: a[0] === '零摄入，能量异常', value: a[0],
        why: '确认未吃就保留实际零摄入和能量异常，供能比留空，仅作诊断。' },
      { label: '长期证据', ok: a[1] === '复热版试吃和营养风险复核', value: a[1],
        why: '现做记录不能代替复热版口味。先补试吃、营养缺测项和长期风险复核，不能仅凭价格决定。' }
    ]
  },
  review({ days }) {
    const result = score(days)
    const n = portions(days)
    return scoreCard(result, '我的周计划') + (result.ok ? `
      <p>共用负担按 ${n}/4 摊入 · ${5*n} 元、${3*n} 分钟、${1.5*n} 件。另加复热等 ${+(0.2*n).toFixed(2)} 元、${n} 分钟、${2*n} 件。</p>
      ${weekReport(result)}` : '')
  }
}
