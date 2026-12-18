import { scoreMeal } from '../../engine/meal.mjs'
import { scoreWeek } from '../../engine/week.mjs'
import { lunch } from '../lunch.mjs'
import { esc } from '../view.mjs'
import { scoreCard } from '../score.mjs'

const lunchNote = '<small>一人午餐 · 计划份额 1/3 · 便利另含操作 3、采购储存 3、决策容错 2 分</small>'

function timedLunch(time) {
  const plan = lunch()
  plan.days[0].meals[0].burden.time = time
  return scoreMeal(plan)
}

function report(title, result) {
  const { activeMin, weightedMin, longestMin } = result.metrics
  return `<p><b>${title}</b>　${result.share ? '' : '日均'}主动 ${+activeMin.toFixed(4)} 分钟，折算 ${+weightedMin.toFixed(4)} 分钟，最长一次 ${+longestMin.toFixed(4)} 分钟。
    时间 ${result.parts.burden.time[0].toFixed(2)} 分，便利 ${result.displayScores.convenience} 分。</p>`
}

const types = [
  ['切配', '1', '拿刀切菜时双手一直忙，按全部分钟记。'],
  ['必须在旁看守', '0.8', '必要看守不能省。人要守在旁边，每分钟记 0.8 分钟。'],
  ['偶尔干预的间隔', '0.4', '间隔按 0.4 算，回来翻动的片段要单独记动手。'],
  ['全自动但要等', '0.1', '没有操作，但还得等它结束，每 10 分钟折算 1 分钟。'],
  ['完全不占时', '0', '可安全自行完成，也不耽误其他事，这段计零。']
]
const classify = {
  title: '等饭算多久？', goal: '给五种时间配对系数',
  bonuses: ['算出这顿饭的折算时间', '找出主动时间'],
  question: '切配 3 分钟后，电饭煲全自动工作 40 分钟。等饭也算动手吗？',
  prediction: ['都算动手', '等待另算'], actual: '主动 3 分钟，自动等待 40 分钟，折算共 7 分钟。',
  intro: lunchNote + '<p>把每个步骤拖到同一行的系数上，或直接点选系数。系数表示每分钟折算成多少分钟。</p>',
  fields: [
    ...types.map(([label, answer, why]) => ({ label, answer, why, options: ['0', '0.1', '0.4', '0.8', '1'] })),
    {
      before: '<p>切配 3 分钟后，再全自动等饭 40 分钟。</p>',
      label: '这顿饭折算多久？', options: ['3 分钟', '7 分钟', '43 分钟'], answer: '7 分钟',
      why: '把两段分别乘系数再相加，3 ＋ 40 × 0.1 ＝ 7 分钟。'
    },
    {
      label: '其中主动多久？', options: ['3 分钟', '7 分钟', '43 分钟'], answer: '3 分钟',
      why: '只有切配在动手，计 3 分钟。自动等待只影响折算时间。'
    }
  ],
  bind(root) {
    for (const [i] of types.entries()) {
      const buttons = root.querySelectorAll(`[data-field="${i}"]`)
      const label = buttons[0].closest('fieldset').querySelector('legend')
      label.draggable = true
      label.ondragstart = e => e.dataTransfer.setData('text/plain', i)
      for (const button of buttons) {
        button.ondragover = e => e.preventDefault()
        button.ondrop = e => {
          e.preventDefault()
          if (e.dataTransfer.getData('text/plain') === String(i)) button.click()
        }
      }
    }
  },
  review() {
    const result = timedLunch([{ kind: 'active', minutes: 3 }, { kind: 'auto', minutes: 40 }])
    return report('切配与等饭', result) + scoreCard(result, '午餐记录')
  }
}

function minutes(a, labels) {
  return `<div class="time-inputs">${Object.entries(labels).map(([key, label]) =>
    `<label>${label}<input type="number" name="${key}" aria-label="${label}" inputmode="decimal"
      step="any" min="0" required value="${esc(a[key] ?? '')}">分钟</label>`
  ).join('')}</div>`
}

function bindMinutes(root, a, change, update) {
  const draft = { ...a }
  update?.(draft)
  for (const input of root.querySelectorAll('.time-inputs input')) {
    input.oninput = () => {
      draft[input.name] = input.valueAsNumber
      change({ [input.name]: input.value === '' ? null : input.valueAsNumber }, false)
      root.querySelector('.actions [role=alert]').textContent = ''
      update?.(draft)
    }
  }
}

function validateMinutes(a, labels) {
  for (const [key, label] of Object.entries(labels)) {
    if (!Number.isFinite(a[key]) || a[key] < 0) return label + '须为非负数，请核实分钟数。'
  }
}

function compare(original, revised, first, second) {
  const delta = revised.scores.convenience[0] - original.scores.convenience[0]
  return `<h2>便利变化 ${delta > 0 ? '＋' : ''}${delta.toFixed(2)} 分</h2>
    ${report(first, original)}${report(second, revised)}
    <div class="grid">${scoreCard(original, first + ' · 明细')}${scoreCard(revised, second + ' · 明细')}</div>`
}

const spans = { wait: '自动等待', start: '分装起点', pack: '分装时长' }
const alternate = { later: '另试分装起点' }
function packLunch({ wait, start, pack }) {
  return timedLunch([{ kind: 'auto', minutes: wait }, { kind: 'active', start, minutes: pack }])
}

const parallel = {
  title: '趁等待分装', goal: '自动等待 10 分钟内连续分装 2 分钟',
  bonuses: ['另试一次完全错开', '找出剩余纯等待'],
  question: '等饭时顺手分装配菜，两段时间怎么记？',
  prediction: ['先把两段相加', '切开重叠的时间'], actual: '完全重叠时折算 2.8 分钟，错开时折算 3 分钟。',
  intro: lunchNote + '<p>原版先等 10 分钟，再分装 2 分钟。试着把分装提前，等饭从第 0 分钟开始。</p>',
  initial: () => ({ wait: 10, start: 10, pack: 2, later: 0 }),
  work: a => minutes(a, spans) + `
    <div class="timeline">
      <div>等饭<span><i></i></span></div>
      <div>分装<span><i></i></span></div>
      <output></output>
    </div>
    <h2>加星挑战 · 选做</h2><p>保持以上时长，再单独试一次，把分装放到等待结束之后。</p>`
    + minutes(a, alternate),
  bind(root, a, change) {
    const [waitBar, packBar] = root.querySelectorAll('.timeline i')
    const output = root.querySelector('.timeline output')
    bindMinutes(root, a, change, draft => {
      const { wait, start, pack } = draft
      const end = start + pack
      const scale = Math.max(1, wait, end)
      const invalid = validateMinutes(draft, spans)
      waitBar.style.width = invalid ? '0' : wait / scale * 100 + '%'
      packBar.style.width = invalid ? '0' : pack / scale * 100 + '%'
      packBar.style.marginLeft = invalid ? '0' : start / scale * 100 + '%'
      output.textContent = invalid || `等饭 0～${wait} 分钟，分装 ${start}～${+end.toFixed(4)} 分钟`
    })
  },
  validate: a => validateMinutes(a, { ...spans, ...alternate }),
  fields: [{ label: '重叠方案还剩多久纯等待？', options: ['8 分钟', '10 分钟', '12 分钟'] }],
  checks(a) {
    const result = packLunch(a)
    const other = packLunch({ ...a, start: a.later })
    return [
      {
        label: '并行分装', value: `等待 ${a.wait} 分钟，第 ${a.start} 分钟起分装 ${a.pack} 分钟`,
        ok: a.wait === 10 && a.pack === 2 && a.start <= 8 && Math.abs(result.metrics.weightedMin - 2.8) < 1e-10,
        why: '重叠段只取最高系数。保持等待 10 分钟，把连续 2 分钟分装放在第 0～8 分钟之间开始。'
      },
      {
        label: '另试错开', value: `第 ${a.later} 分钟起`, ok: a.later >= a.wait,
        why: `分装起点不早于等待终点，两段才完全错开。另试折算 ${+other.metrics.weightedMin.toFixed(4)} 分钟。`
      },
      {
        label: '剩余纯等待', value: a[0], ok: a[0] === '8 分钟',
        why: '从等待中扣出实际动手的片段，10 − 2 ＝ 8 分钟。折算为 2 ＋ 8 × 0.1 ＝ 2.8 分钟。'
      }
    ]
  },
  review: a => compare(packLunch({ wait: 10, start: 10, pack: 2 }), packLunch(a), '原版 · 先等后做', '改版 · 你的安排')
}

const trip = { route: '顺路采购', cook: '制作', wash: '洗碗' }
function tripLunch({ route, cook, wash }, dedicated = false) {
  return timedLunch([
    dedicated ? { kind: 'active', minutes: 12 } : { kind: 'active', minutes: 12, extraMin: route },
    { kind: 'active', minutes: cook },
    { kind: 'active', minutes: wash, task: 'wash' }
  ])
}

const missing = {
  title: '被漏掉的路程', goal: '补齐顺路采购和洗碗，保留原来的制作时间',
  bonuses: ['切换到专程采购', '避免重复扣清洗分'],
  question: '原版只记了在厨房制作的 4 分钟，你觉得这次计时完整吗？',
  prediction: ['从进厨房才开始', '还有别的步骤'], actual: '顺路多走 2 分钟，制作 4 分钟，洗碗 1 分钟，共 7 分钟。',
  intro: lunchNote + `<p>原版只记了制作 4 分钟。今天回家路上顺便买菜，全程 12 分钟，平时走 10 分钟。
    饭后洗碗用了 1 分钟。请在改版里填入各步应计的分钟数。</p>`,
  initial: () => ({ route: 0, cook: 4, wash: 0 }),
  work: a => minutes(a, trip),
  bind: bindMinutes,
  validate: a => validateMinutes(a, trip) || (a.route > 12 ? '顺路采购不能超过全程 12 分钟。' : ''),
  fields: [
    {
      before: '<p>假如今天专门出门买菜，往返仍需 12 分钟。为这次出行单独切换计时方式。</p>',
      label: '另试采购方式', options: ['顺路采购', '专程采购']
    },
    { label: '洗碗分钟计入哪项？', options: ['只计时间', '只计清洗', '两项都计'] }
  ],
  checks(a) {
    const other = tripLunch(a, a[0] === '专程采购')
    return [
      { label: '顺路采购', value: a.route + ' 分钟', ok: a.route === 2,
        why: '顺路只计额外路程。用今天的 12 分钟减去平时的 10 分钟。' },
      { label: '制作', value: a.cook + ' 分钟', ok: a.cook === 4,
        why: '原来动手做饭的 4 分钟仍算在内，保留这一段。' },
      { label: '清理', value: a.wash + ' 分钟', ok: a.wash === 1,
        why: '别漏掉洗碗。饭后清理也在动手，按记录补上 1 分钟。' },
      { label: '另试采购方式', value: a[0], ok: a[0] === '专程采购',
        why: `专程采购计全程 12 分钟。另试方案按当前设置折算 ${+other.metrics.weightedMin.toFixed(4)} 分钟。` },
      { label: '洗碗分钟归属', value: a[1], ok: a[1] === '只计时间',
        why: `分钟只计入时间。件数、难度和环境没变，清洗仍为 ${other.displayScores.cleaning} 分。` }
    ]
  },
  review: a => compare(timedLunch([{ kind: 'active', minutes: 4 }]), tripLunch(a), '原版 · 只记制作', '改版 · 补齐记录')
}

function prepWeek(batchMinutes) {
  const { origin, targetKcal, days, versions, procurement } = lunch()
  const meal = days[0].meals[0]
  const batch = batchMinutes != null
  if (batch) versions.weekend = {
    safety: { status: 'pass' }, observedDays: 7, eatenCount: 7,
    tastings: [{ taste: 8, comfort: 8, acceptance: 7 }]
  }
  const batches = batch ? {
    weekend: { eatenPortions: 7, burden: {
      time: [{ kind: 'active', minutes: batchMinutes }], costs: [],
      wash: { items: [], difficulty: [], areas: [] }
    } }
  } : {}
  const nutrition = { ...meal.nutrition, darkVegetables: 90, eggs: 0, meat: 85, fish: 0, nuts: 0, soy: 0 }
  return scoreWeek({
    origin, targetKcal, scope: 'week', batches, procurement, versions,
    review: { status: 'pass', needsImprovement: true, reasons: ['本周食物种类偏少'] },
    days: Array.from({ length: 7 }, (_, i) => ({
      date: '2026-12-0' + (i + 1),
      meals: ['breakfast', 'lunch', 'dinner'].map(slot => ({
        ...meal, id: slot + i, slot, nutrition,
        versionId: batch && slot === 'lunch' ? 'weekend' : 'rice',
        batchId: batch && slot === 'lunch' ? 'weekend' : null,
        burden: { ...meal.burden, time: !batch && slot === 'lunch' ? [{ kind: 'active', minutes: 12 }] : [] }
      }))
    }))
  })
}

const batchTime = { batch: '另试批次时长' }
const weekend = {
  title: '周末集中做还是每天做？', goal: '选出每次动手不超过 30 分钟的周方案',
  bonuses: ['算出集中做的日均主动时间', '核对两案时间分'],
  question: '周末一次动手 70 分钟，或每天动手 12 分钟。哪种更适合忙碌的一周？',
  prediction: ['只看日均', '还要看单次时长'], actual: '每日现做满足单次上限。集中做日均更短，但一次要忙 70 分钟。',
  intro: `<p>连续 7 天，每天吃 1 份午餐。两案已分别试吃，安全已核实，其余用时均为零。便利另含操作 3、采购储存 3、决策容错 2 分。</p>
    <details><summary>查时间分曲线</summary>日均折算 5、10、15 分钟分别得 15、14.5、14 分，节点之间按直线计算。</details>`,
  initial: () => ({ batch: 70 }),
  work: a => '<details open><summary>额外试算 · 仅改变一批 7 份的动手时间，答题仍看原案</summary>'
    + minutes(a, batchTime) + '</details>',
  bind: bindMinutes,
  validate: a => validateMinutes(a, batchTime),
  fields: [
    {
      label: '哪种安排满足单次上限？',
      options: [
        { text: '周末集中做', detail: '一次 70 分钟，吃 7 份', meal: 0 },
        { text: '每日现做', detail: '每天 12 分钟，做 1 份', meal: 0 }
      ],
      answer: '每日现做', why: '一次连续 70 分钟超过 30 分钟。看最长一次操作，选每天只用 12 分钟的方案。'
    },
    {
      label: '集中做的日均主动时间？', options: ['10 分钟', '12 分钟', '70 分钟'], answer: '10 分钟',
      why: '一批实吃 7 份，分在 7 天，日均主动 70 ÷ 7 ＝ 10 分钟。'
    },
    {
      label: '集中做与每日现做的时间分？', options: ['14.3 和 14.5', '14.5 和 14.3', '0 和 14.3'], answer: '14.5 和 14.3',
      why: '按日均折算时间查曲线。10 分钟得 14.5 分，从 10 到 15 分钟每多 1 分钟少 0.1 分，12 分钟得 14.3 分。'
    }
  ],
  review(a) {
    return report('另试批次', prepWeek(a.batch)) + compare(prepWeek(70), prepWeek(), '原版 · 周末集中做', '改版 · 每日现做')
  }
}

export default {
  number: 3, title: '时间魔法', levels: [classify, parallel, missing, weekend]
}
