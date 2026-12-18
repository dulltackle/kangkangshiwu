import { state, save } from './store.mjs'
import { lunch } from './lunch.mjs'
import { scoreCard } from './score.mjs'
import { scoreMeal } from '../engine/meal.mjs'
import { cat, meal } from './view.mjs'

export const finished = () => Array.from({ length: 40 }, (_, i) => state.stars[i + 1]).every(Boolean)

export function eventEntry() {
  return state.stars[24] ? `<button class="event-entry" data-go="events">${finished() ? '持续随机挑战' : '进阶事件练习'}</button>` : ''
}

const events = [
  {
    name: '食材涨价', change: '食材涨了 20%，能源单价不变。',
    options: ['只调整食材费', '整份费用乘 1.2'], answer: 0,
    why: '只把食材 4.50 元调到 5.40 元，能源仍是 0.50 元。',
    apply: ({ burden }) => { burden.costs[0].yuan *= 1.2 }
  },
  {
    name: '冷冻空间不足', change: '冷冻格放不下，这份便当已经确认储存失温。',
    options: ['赶紧复热省时', '弃用失温餐'], answer: 1,
    why: '储存条件不达标且已确认失温，先停用这份便当。下批按可用空间减量。',
    apply: (_, plan) => {
      plan.procurement[1] = false
      plan.versions.rice.safety = { status: 'reject', reasons: ['储存失温'] }
    }
  },
  {
    name: '临时加班', change: '临时加班，主动时间上限从 5 分钟缩到 3 分钟。',
    options: ['省掉清洗', '保留原计时'], answer: 1, activeLimit: 3,
    why: '变的是可用时间，原流程仍要动手 4 分钟。另选更快的餐，不能漏记清洗。'
  },
  {
    name: '常用菜缺货', change: '西兰花缺货，常规路线买不齐。另一次出门顺带买到，价格不变，没有额外绕路。',
    options: ['扣采购便利分', '仍算一次买齐'], answer: 0,
    why: '原料没换，费用和用时不变。需要分两趟买，采购便利少 1 分。',
    apply: (_, plan) => { plan.procurement[0] = false }
  },
  {
    name: '配送加费', change: '这次配送另收 2 元，未包含在食材费里。',
    options: ['算在原价里', '另计配送费'], answer: 1,
    why: '额外支出需要单列。试试能否顺路自提，并核查多花的时间。',
    apply: ({ burden }) => burden.costs.push({ kind: 'delivery', yuan: 2 })
  },
  {
    name: '采购绕路', change: '顺路购物全程 12 分钟，比原路线多走 2 分钟。',
    options: ['计入额外路程', '全程都算'], answer: 0,
    why: '本餐只多用 2 分钟。换个取货点，把额外路程压到 1 分钟以内。',
    apply: ({ burden }) => burden.time.push({ kind: 'active', minutes: 12, extraMin: 2 })
  },
  {
    name: '设备停用', change: '自动加热设备停用。备用设备必须全程看守 20 分钟，费用、试吃与安全均已核对，其他记录相同。',
    options: ['仍按自动等待', '按看守折算'], answer: 1,
    why: '看守 20 分钟折算 16 分钟，另有主动 4 分钟。时间不足就换餐，不能省去看守。',
    apply: ({ burden }) => { burden.time[2].kind = 'watch' }
  },
  {
    name: '改用耗材', change: '新增合规食品包装 0.50 元，收拾垃圾另用 1 分钟。',
    options: ['只计包装费', '计费也计时'], answer: 1,
    why: '耗材算成本，处理垃圾算主动时间。刚好用完主动时间仍达标。',
    apply: ({ burden }) => {
      burden.costs.push({ kind: 'supply', yuan: 0.5 })
      burden.time.push({ kind: 'active', minutes: 1 })
    }
  },
  {
    name: '食材报废', change: '另有 1.50 元食材报废，原费用只含实际吃下的部分，清理已计时。',
    options: ['另计未入账损耗', '只算吃下的部分'], answer: 0,
    why: '损耗只补记一次，不增加摄入量。下次按需少买，减少剩料。',
    apply: ({ burden }) => burden.costs.push({ kind: 'loss', yuan: 1.5 })
  },
  {
    name: '实吃份数减少', change: '原来一批实吃两份，共 10 元、主动 8 分钟、自动等 40 分钟、洗 6 件。现丢弃一份，只吃一份。',
    options: ['仍按两份均分', '仅一份分摊'], answer: 1,
    why: '整批负担只由吃掉的一份承担，摄入量仍是一份。下次按实际需求减量。',
    prepare(plan, row) {
      row.batchId = 'pair'
      plan.batches = { pair: { eatenPortions: 2, burden: {
        ...row.burden,
        costs: [{ kind: 'ingredient', yuan: 9 }, { kind: 'energy', yuan: 1 }],
        time: row.burden.time.map(line => ({ ...line, minutes: line.minutes * 2 })),
        wash: { items: ['内胆', '锅盖', '饭铲', '饭盒', '盒盖', '餐具'], difficulty: ['oil', 'scrub'], areas: [] }
      } } }
      row.burden = { costs: [], time: [], wash: { items: [], difficulty: [], areas: [] } }
      plan.evidence = { 'batches.pair.burden.costs[0].yuan': {
        kind: 'estimated', source: '批次任务单', date: '2026-12-01', basis: '整批费用扣除能源', unit: '元'
      } }
    },
    apply: (_, plan) => { plan.batches.pair.eatenPortions = 1 }
  },
  {
    name: '临时加餐', change: '午餐没吃饱，当餐追加一包即食米饼，折合谷类 15 g。另付 1 元、用时 1 分钟，增加 50 kcal、碳水 12.5 g。整套搭配已试吃核准，其他记录相同。',
    options: ['回填三项', '只补热量'], answer: 0,
    why: '当餐加吃的米饼一起回填营养、费用和用时。计划份额保持不变。',
    apply: ({ burden, nutrition }) => {
      burden.costs.push({ kind: 'ingredient', yuan: 1 })
      burden.time.push({ kind: 'active', minutes: 1 })
      nutrition.energy += 50
      nutrition.carbs += 12.5
      nutrition.grains += 15
    }
  },
  {
    name: '复热方式变化', change: '改用另一种复热方式。安全、费用和用时核对无误，新版尚未试吃。',
    options: ['新版重新试吃', '沿用原版体验'], answer: 0,
    why: '复热方式改变后要单独试吃。原版体验保留，新版体验仍在 0～8 分之间。',
    apply: (row, plan) => {
      row.versionId = 'reheated'
      plan.versions.reheated = { safety: { status: 'pass' }, tastings: [] }
    }
  },
  {
    name: '漏记清洗', change: '漏记了一个饭盒，另用 1 分钟洗净，无额外难度或清理区域。',
    options: ['清洗分再扣分钟', '分别计件和计时'], answer: 1,
    why: '清洗只多算一件，分钟只算进主动时间。可以考虑安全复用熟食容器。',
    apply: ({ burden }) => {
      burden.wash.items.push('饭盒')
      burden.time.push({ kind: 'active', minutes: 1, task: 'wash' })
    }
  },
  {
    name: '烹饪失败重做', change: '第一锅失败后全部丢弃，清洗后原样重做。两次费用、时间和洗具相同，主动处理合计超过 3 个阶段，最终只吃成功的一份。',
    options: ['计入整次返工', '只算第二锅'], answer: 0,
    why: '两轮制作都要计费、计时和清点洗具，摄入只记成功的一份。先核对步骤再开锅。',
    apply: ({ burden }) => {
      burden.costs.push(...burden.costs)
      burden.time.push(...burden.time)
      burden.wash.items.push(...burden.wash.items.map(item => '重做' + item))
      burden.operation[0] = false
    }
  },
  {
    name: '标签缺项', change: '新标签没有反式脂肪含量。其余记录和门槛核查结论不变。',
    options: ['按零摄入算', '保留得分区间'], answer: 1,
    why: '反式脂肪一项保留 0～1 分，不能直接填零摄入。补查标签或检测记录再排名。',
    apply: ({ nutrition }) => { nutrition.transFat = null }
  }
]

const decisions = ['可以照做', '超出限制', '先补证据', '淘汰方案']

function choices(title, options, group, selected) {
  return `<fieldset><legend>${title}</legend><div class="choices">${options.map((text, i) =>
    `<button data-group="${group}" value="${i}" aria-pressed="${i === selected}">${text}</button>`
  ).join('')}</div></fieldset>`
}

export function eventRound(root, index) {
  const key = finished() ? 'eventChallenge' : 'eventPractice'
  if (index != null || !state[key]) {
    state[key] = { index: index ?? Math.floor(Math.random() * events.length), picks: [null, null], history: [], revealed: false }
  }
  const game = state[key]
  const event = events[game.index]
  const plan = lunch()
  const row = plan.days[0].meals[0]
  row.burden.time.push({ kind: 'auto', minutes: 20 })
  event.prepare?.(plan, row)
  const before = scoreMeal(plan)
  const changed = structuredClone(plan)
  event.apply?.(changed.days[0].meals[0], changed)
  const after = scoreMeal(changed)
  const limits = [
    ['costYuan', '费用', 6, '元'], ['activeMin', '主动', event.activeLimit ?? 5, '分钟'],
    ['weightedMin', '折算', 8, '分钟'], ['washCount', '清洗', 3, '件']
  ]
  const missed = limits.filter(([key, , max]) => after.metrics[key] > max).map(([, name]) => name)
  const decision = after.status === 'reject' ? 3 : !after.rankable ? 2 : missed.length ? 1 : 0
  const reason = ['仍能入榜且满足所有限制。', `超出限制的项目有${missed.join('、')}。`,
    '证据不全，先补证据再入榜。', '食品安全未通过，即使省时也要淘汰。'][decision]
  function draw() {
    save()
    const { picks, revealed } = game
    const success = picks[0] === decision && picks[1] === event.answer
    root.innerHTML = `<section class="sheet event-round">
      <header>
        <small>${finished() ? '持续随机挑战' : '进阶事件练习'} · 不影响主线星级</small>
        <div class="dialog">${meal(0)}<p><b>原版 · 鸡腿蔬菜焖饭</b>每份食材 4.50 元，能源 0.50 元。主动 4 分钟，另自动等待 20 分钟，清洗 3 件。</p></div>
        <div class="event-draw">
          <label>事件卡 <select>${events.map(item => `<option ${event === item ? 'selected' : ''}>${item.name}</option>`).join('')}</select></label>
          <button id="shuffle">随机新局</button>
        </div>
      </header>
      <div class="dialog">${cat(revealed ? success ? 5 : 3 : 1)}<p><b>${revealed ? success ? '应对成功' : '再想一想' : '星星'}</b>${event.change}</p></div>
      <p>午餐份额 1/3。须能正式入榜，${limits.map(([,name,max,unit]) => name + '最多 ' + max + ' ' + unit).join('，')}。</p>
      ${revealed ? `
        <div class="checks"><p class="${picks[0] === decision ? 'yes' : 'no'}">
          你选了${decisions[picks[0]]}。${reason}</p>
          <p class="${picks[1] === event.answer ? 'yes' : 'no'}">你选了${event.options[picks[1]]}。${event.why}</p></div>
        <h2>原版 → 事件后</h2>
        <div class="event-deltas">
        ${event.activeLimit ? `<b>主动上限 5 → ${event.activeLimit} 分钟</b>` : ''}
        ${limits.map(([key, name, , unit]) => {
          const format = n => key === 'costYuan' ? n.toFixed(2) : n
          return `<span>${name} ${format(before.metrics[key])} → ${format(after.metrics[key])} ${unit} · ${missed.includes(name) ? '超限' : '达标'}</span>`
        }).join('')}
        <span>能量 ${before.contribution.energy} → ${after.contribution.energy} kcal</span>
        <span>采购储存 ${before.parts.burden.procurement[0]} → ${after.parts.burden.procurement[0]} 分</span>
        </div>
        <div class="grid">${scoreCard(before, '原版')}${scoreCard(after, '事件后')}</div>` : `
        ${choices('现在能照做吗？', decisions, 0, picks[0])}
        ${choices('复算依据', event.options, 1, picks[1])}`}
      <div class="actions">
        <button data-go="play">返回主线</button>
        ${revealed ? '<button id="retry">改一处</button>' : `
          <button id="undo" ${game.history.length ? '' : 'disabled'}>撤销</button>
          <button class="primary" id="reveal" ${picks[0] == null || picks[1] == null ? 'disabled' : ''}>揭晓结果</button>`}
      </div>
    </section>`
    root.querySelector('select').onchange = e => eventRound(root, e.target.selectedIndex)
    root.querySelector('#shuffle').onclick = () => {
      const offset = 1 + Math.floor(Math.random() * (events.length - 1))
      eventRound(root, (game.index + offset) % events.length)
      window.scrollTo(0, 0)
    }
    root.querySelectorAll('[data-group]').forEach(button => {
      button.onclick = () => {
        game.history.push(picks)
        game.picks = [...picks]
        game.picks[button.dataset.group] = +button.value
        draw()
      }
    })
    if (!revealed) root.querySelector('#undo').onclick = () => { game.picks = game.history.pop(); draw() }
    root.querySelector(revealed ? '#retry' : '#reveal').onclick = () => {
      game.revealed = !revealed
      draw()
      window.scrollTo(0, 0)
    }
  }
  draw()
}
