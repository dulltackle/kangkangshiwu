import { comparePlans } from '../../engine/compare.mjs'
import { rotation, improved } from '../../examples/week.mjs'

const cold = structuredClone(rotation)
cold.id = 'cold'
cold.summary.experience.safety = { status: 'reject', reasons: ['储存失温'] }
cold.summary.nutrition.fiber = 25
const quick = structuredClone(rotation)
quick.id = 'quick'
Object.assign(quick.summary.burden, { ingredientYuan: 9, activeMin: 5 })
quick.summary.experience.tasteGate = { status: 'reject', reasons: ['一款必吃版口味 5 分'] }

const screening = comparePlans([cold, quick, rotation]).base
const candidates = screening.results.map((result, i) => ({
  title: ['高分案', '快手案', '周轮换'][i], result
}))
const original = screening.results[2]

const screen = {
  title: '先筛再找缺口', goal: '筛出可入榜的一案，指出依据和最大营养缺口',
  bonuses: ['核查限制项', '核查矿物质'],
  question: '分数和价格都很诱人，先看哪一栏？',
  prediction: ['先看总分', '先查资格'], expected: '先查资格',
  skills: ['营养健康', '营养健康', '口味与体验'],
  actual: '先核查安全、长期风险和每款必吃版的口味，再对照营养八项的失分。',
  intro: '<p>同目标的三份周计划，长期严重风险已排除。高分案的试吃来自以往安全批次，快手案与周轮换的安全已核实。费用与主动分钟均为日均。</p>',
  fields: [
    {
      label: '保留哪份周计划？',
      options: candidates.map(({ title, result }, i) => ({
        text: title, meal: [4, 8, 0][i],
        detail: `${result.metrics.costYuan} 元 · ${result.metrics.activeMin} 分钟 · ${[
          '合计 ' + result.displayTotal + ' 分，储存失温', '一款必吃版口味 5 分', '各款口味达标，有一般营养偏差'
        ][i]}`
      })),
      answer: candidates.find(row => row.result.rankable).title,
      why: '核对失温和口味两张记录，只有周轮换通过门槛。一般偏差可改良。'
    },
    {
      label: '高分案的依据', options: ['分高可抵风险', '安全否决', '等试吃再定'], answer: '安全否决',
      why: '失温已确认，分数只能用来诊断。撤下这份计划，不要再试吃失温餐。'
    },
    {
      label: '快手案的依据', options: ['必吃版口味不合格', '最省钱省时就入榜', '看周平均口味'], answer: '必吃版口味不合格',
      why: '必吃版口味 5 分低于 6 分，其他餐无法抵消。先替换这一版，再核对门槛。'
    },
    {
      before: '<h2>周轮换 · 八项记录</h2><p>能量、蛋白质、脂肪与碳水均满分。每天纤维 20 g、钠 2,200 mg，其他限制项达标。日均钙 656 mg，其他矿物质达标。两项维生素各达 89%，其余达标。日均 9 种，全周 20 种，六组满额。</p>',
      label: '周轮换失分最多的一项',
      options: ['能量', '蛋白质', '脂肪与碳水', '膳食纤维', '维生素', '矿物质', '食物结构', '限制项'],
      answer: original.largestNutritionGaps[0].label,
      why: '3 × 20 ÷ 25 ＝ 2.40，纤维失 0.60 分，超过结构的 0.45 分。逐项用满分减去得分。'
    },
    {
      label: '每天的限制项', options: ['钠达标', '钠偏高', '添加糖偏高'], answer: '钠偏高',
      why: '对照 2,000 mg，钠每天多 200 mg。先核查酱料。'
    },
    {
      label: '日均矿物质', options: ['钙不足', '钙偏高', '全部达标'], answer: '钙不足',
      why: '800 − 656 ＝ 144，日均钙还差 144 mg。按缺口复核奶类份量。'
    }
  ],
  results: () => candidates
}

const revisions = ['只换主食', '换主食并改做法'].map((title, i) => {
  const plan = structuredClone(rotation)
  plan.id = i ? 'stew' : 'beans'
  plan.changes = ['杂豆替换部分精米']
  if (i) plan.changes.push('另锅炖煮')
  plan.summary.nutrition.fiber = 25
  plan.summary.burden.activeMin += i * 2
  plan.summary.experience = { safety: { status: 'pass' } }
  return { title, plan }
})
const refit = comparePlans([rotation, improved, ...revisions.map(item => item.plan)], {
  repair: { part: 'fiber', target: 3 }, trialExperience: 6.2
})
const chosen = a => revisions.find(item => item.title === a[0])
const fixed = n => n.toFixed(2)
const signed = n => (n < 0 ? '−' : n > 0 ? '＋' : '') + fixed(Math.abs(n))
const diff = delta => [...new Set(delta.total.map(signed))].join('～')
const standing = (row, rank = '') => row.rank ? `${row.grade} 级 · ${rank}第 ${row.rank} 名` : '待验证 · 不入排名'
const burden = ({ costYuan, activeMin, weightedMin, washCount }) =>
  `${fixed(costYuan)} 元，主动 ${+activeMin.toFixed(2)} 分钟，折算 ${+weightedMin.toFixed(2)} 分钟，每餐洗 ${washCount} 件`

function revisionReview(id, title) {
  const row = refit.base.results.find(item => item.id === id)
  const pair = refit.base.pairs.find(item => item.ids[1] === id)
  return `<article class="score"><h2>${title}</h2>
    <p>${row.displayTotal} 分 · ${standing(row)} · 相对原版 ${diff(pair.delta)} 分</p>
    <p>日均 ${burden(row.metrics)}。纤维 2.40 → ${fixed(row.parts.nutrition.fiber[0])} 分。</p>
    <p>${row.gaps.join('，') || '题设八项均达目标，实际克数待核实'}。${pair.reason}</p></article>`
}

const repair = {
  title: '只改一处', goal: '用最少改动补足纤维，处理新版试吃单',
  bonuses: ['核算整套改良区间', '另做体验试算'],
  question: '杂豆饭的味道变了，原来的试吃单还能用吗？',
  prediction: ['原口味可以沿用', '要另测新版'], expected: '要另测新版',
  skills: ['营养健康', '口味与体验', '口味与体验', '口味与体验'], predictionSkill: '口味与体验',
  actual: '只换主食就能补足。味道改变，新版试吃单留空，安全核实后再试。',
  intro: '<p>保留周轮换，另做新版。目标每天 25 g 纤维。两种改法都用杂豆替换部分精米，味道改变，安全已核实。除纤维、主动时间和体验外，其余记录不变。</p>',
  work(a) {
    const version = chosen(a)?.plan.summary
    return `<div class="grid"><p><b>原版 · 90.15 分</b><br>每天纤维 20 g，主动 10 分钟，体验 6.20 分。</p>
      <p><b>新版 · ${chosen(a)?.title ?? '待选'}</b><br>${version ? `每天纤维 ${version.nutrition.fiber} g，主动 ${version.burden.activeMin} 分钟。` : ''}
      试吃单 · ${a[1] === '沿用原版' ? '拟抄入 6.20 分' : a[1] === '直接记零' ? '拟记 0 分' : '空白'}。</p></div>`
  },
  fields: [
    {
      label: '复制原版并改动',
      options: revisions.map(({ title, plan }) => ({ text: title, detail: plan.changes.join('、') + ' · 25 g' })),
      answer: value => refit.base.repairs.some(item => item.id === revisions.find(r => r.title === value)?.plan.id),
      why: '只换主食就能补足。另锅炖煮还要多动手 2 分钟，保留原做法。'
    },
    {
      label: '新版试吃单', options: ['另开空单，重新试吃', '沿用原版', '直接记零'], answer: '另开空单，重新试吃',
      why: '味道改变，旧体验不能结转。保留未知，单独试吃新版并重新观察长期接受度。'
    },
    {
      before: '<p>另算整套改良版。减酱料、换杂豆、轮换深色蔬菜、调奶量，题设营养八项满分。日均 16.50 元，折算 14 分钟，其他便利 8 分、清洗 10 分，尚未试吃。</p>',
      label: '整套改良未试吃', options: ['84.20，B 级', '84.20～92.20，待验证', '90.40，A 级'],
      answer: refit.base.results[1].displayTotal + '，待验证',
      why: '35 ＋ 22.10 ＋ 17.10 ＋ 10 ＝ 84.20。给未知体验留出 0～8 分，暂不排名。'
    },
    {
      label: '若体验仍为 6.20 分', options: ['90.40，比原版多 0.25 分', '92.20，比原版多 2.05 分', '90.15，没有变化'],
      answer: fixed(refit.trial.total[0]) + '，比原版多 ' + fixed(refit.trial.delta[0]) + ' 分',
      why: '在 84.20 上只加假设的 6.20，再减原版总分。试算不能填入试吃单。'
    }
  ],
  review(a) {
    const { trial } = refit
    return `<h2>原版 · ${original.displayTotal} 分 · ${standing(original)}</h2>
      <p>日均 ${burden(original.metrics)}。最长一次操作未记录。${original.gaps.join('，')}。</p>
      ${revisionReview(chosen(a).plan.id, '本次改动 · ' + chosen(a).title)}
      ${revisionReview(improved.id, '整套改良 · 未试吃')}
      <details><summary>比较原版与两份新版的三种不利情景</summary>
        <h3>原版</h3>${scenarioCards(refit, 0)}
        <h3>${chosen(a).title}</h3>${scenarioCards(refit, revisions.indexOf(chosen(a)) + 2, '改动后')}
        <h3>整套改良</h3>${scenarioCards(refit, 1, '改动后')}</details>
      <h2>另算 · 假设体验仍为 ${fixed(trial.experience)} 分</h2>
      <p>${fixed(trial.total[0])} 分，比原版多 ${fixed(trial.delta[0])} 分。${trial.reason}</p>`
  },
  results: a => [
    { title: '周轮换', result: original },
    { title: chosen(a).title, result: refit.base.results.find(row => row.id === chosen(a).plan.id) },
    { title: '整套改良', result: refit.base.results[1] }
  ]
}

const scenarios = { base: '原版', price: '仅涨价', slow: '仅变慢', both: '同时发生' }
function scenarioCards(comparison, index, baseTitle = '原版') {
  return `<div class="grid">${Object.entries(scenarios).map(([key, label]) => {
    const { results, deltas } = comparison[key]
    const row = results[index]
    const rank = row.rank && results.filter(other => other.rank === row.rank).length > 1 ? '并列' : ''
    return `<article class="score"><b>${key === 'base' ? baseTitle : label} · ${row.displayTotal} 分</b>
      <p>${standing(row, rank)}${deltas[index] ? ' · ' + diff(deltas[index]) + ' 分' : ''}</p>
      <small>日均 ${burden(row.metrics)}</small></article>`
  }).join('')}</div>`
}

const changes = comparePlans([rotation])
const curves = `<details><summary>查表 · 相邻节点之间直线插值</summary>
  <p>成本 10、15、20 元对应 20、18、15 分。折算 5、10、15、20 分钟对应 15、14.5、14、13.5 分。总分 90 到不足 95 为 A，80 到不足 90 为 B。</p></details>`
const adjusted = a => {
  const plan = structuredClone(rotation)
  const line = plan.summary.burden
  if (a[1]) line.ingredientYuan *= 1.2
  if (a[1] === '全部费用') line.otherYuan *= 1.2
  if (a[2]) line.activeMin *= 1.2
  if (a[2] === '全部时段') line.autoMin *= 1.2
  return plan
}

const stress = {
  title: '加班遇上涨价', goal: '折算等待，设置两项变化，核对三种情景',
  bonuses: ['计算新开销', '解释等级变化'],
  question: '切配变慢 20%，电饭煲的自动程序也会延长吗？',
  prediction: ['等待也变慢', '自动程序不变'], expected: '自动程序不变',
  skills: ['制作便利', '经济成本', '制作便利', '经济成本', '制作便利', '经济成本', '经济成本', '制作便利'],
  actual: '只改主动分钟。即使从 A 降到 B，实际也只少 0.20 分，先复测操作时间。',
  intro: `<p>原版每天主动 10 分钟，另有全自动但需要等的 20 分钟。日均食材 13 元，其余 2 元。营养 33.65、非时间便利 8、清洗 10、体验 6.20 分。</p>
    <p>食材涨价 20%，主动操作变慢 20%。分别安排两项变化，再从原版独立核算三次。</p>${curves}`,
  work(a) {
    const line = adjusted(a).summary.burden
    return `<p><b>改动单 · 两项叠加</b><br>食材 ${fixed(line.ingredientYuan)} 元，其他 ${fixed(line.otherYuan)} 元，
      主动 ${line.activeMin} 分钟，自动等待 ${line.autoMin} 分钟。</p>`
  },
  fields: [
    {
      label: '原版折算', options: ['10 分钟', '30 分钟', '12 分钟'], answer: original.metrics.weightedMin + ' 分钟',
      why: '自动等待需要等它完成，按 0.1 折算。10 ＋ 20 × 0.1 ＝ 12 分钟。'
    },
    {
      label: '涨价 20% 的项目', options: ['全部费用', '食材'], answer: '食材',
      why: '恢复原始账单，仅把 13 元食材乘以 1.2，其余 2 元不变。'
    },
    {
      label: '变慢 20% 的时段', options: ['主动操作', '全部时段'], answer: '主动操作',
      why: '主动操作由 10 变成 12 分钟。电饭煲的等待仍为 20 分钟，请恢复自动段。'
    },
    ...['price', 'slow', 'both'].map((key, i) => {
      const row = changes[key].results[0]
      return {
        label: scenarios[key],
        options: [
          ['88.35，B 级', '88.59，B 级', '90.15，A 级'],
          ['89.95，B 级', '90.15，A 级', '89.91，B 级'],
          ['88.11，B 级', '89.95，B 级', '88.39，B 级']
        ][i],
        answer: row.displayTotal + '，' + row.grade + ' 级',
        why: [
          '时间不动。新成本分为 16.44，比原版少 1.56 分，再从 90.15 扣除。',
          '费用不动。时间分从 14.30 变为 14.10，请按未舍入总分核对等级。',
          '两项都变。分别扣去 1.56 和 0.20 分，不要放大其他费用或等待。'
        ][i]
      }
    }),
    {
      label: '涨价后日均', options: ['15.60 元', '17.60 元', '18.00 元'], answer: fixed(changes.price.results[0].metrics.costYuan) + ' 元',
      why: '食材 13 × 1.2 ＝ 15.60 元，别忘了加上其他费用 2 元。'
    },
    {
      label: '仅变慢的实际影响', options: ['折算 14 分钟，少 0.20 分', '折算 14.4 分钟，少 0.24 分', '降一级，少 10 分'],
      answer: '折算 14 分钟，少 0.20 分', why: '12 ＋ 20 × 0.1 ＝ 14 分钟，90.15 − 89.95 ＝ 0.20。看真实分差再决定。'
    }
  ],
  review(a) {
    const mine = comparePlans([adjusted(a)]).base.results[0]
    return `<h2>你的两项设置</h2><p>${burden(mine.metrics)}，合计 ${mine.displayTotal} 分。</p>
      <h2>按题设复算</h2>${scenarioCards(changes, 0)}`
  },
  results: () => Object.entries(scenarios).map(([key, title]) => ({ title, result: changes[key].results[0] }))
}

const fast = structuredClone(rotation)
fast.id = 'fast'
Object.assign(fast.summary.burden, { activeMin: 8, ingredientYuan: 13.4 })
const match = comparePlans([rotation, fast])
const names = ids => ids.map(id => id === rotation.id ? '甲' : '乙').join('、')
const { winners, frontier } = match.base.groups[0]
const categories = {
  total: '综合', nutrition: '营养', cost: '最低成本', active: '主动最短',
  cleaning: '最易清洗', taste: '最好吃', batch: '批量制作'
}
function seat(label, value) {
  if (value === '并列') return `<p><b>${label} · 并列</b><br>甲、乙都入选</p>`
  const row = match.base.results.find(item => names([item.id]) === value)
  return `<p><b>${label} · ${row ? names([row.id]) : '待选'}</b><br>${row ? burden(row.metrics) : ''}</p>`
}

const finale = {
  title: '下周怎么吃？', goal: '核算周分，选出两项优胜，说明取舍',
  bonuses: ['核对变慢名次', '找出 Pareto 前沿'],
  question: '两份周计划各有优势，综合第二名要直接放弃吗？',
  prediction: ['只留综合第一', '还要比较具体取舍'], expected: '还要比较具体取舍',
  skills: ['营养健康', '营养健康', '经济成本', '制作便利', '制作便利', '经济成本', '制作便利', '营养健康'],
  actual: '甲省钱，乙省时间。两案都要补足营养缺口，可以按下周最紧张的资源选择。',
  intro: `<p>同一目标、同等证据的连续 7 天记录，均通过门槛。营养 33.65、清洗 10、体验 6.20，操作、采购、决策合计 8 分。日均另有 2 元杂费、20 分钟全自动等待。</p>
    <div class="grid"><p><b>甲 · 周轮换</b><br>日均食材 13 元，主动 10 分钟。</p>
      <p><b>乙 · 快切版</b><br>日均食材 13.40 元，主动 8 分钟。</p></div>${curves}`,
  work: a => `<div class="grid">${seat('综合席', a[2])}${seat('省时席', a[3])}</div>`,
  fields: [
    {
      label: '核算周期', options: ['平均单餐总分', '独立汇总整周五项'], answer: '独立汇总整周五项',
      why: '平均单餐分漏掉周去重和按日均摄入量计分的项目。回到周汇总，分别计算五项再相加。'
    },
    {
      label: '甲、乙周分', options: ['90.15、90.35', '90.15、90.11', '90.11、90.15'],
      answer: match.base.results.map(row => row.displayTotal).join('、'),
      why: '共同部分 57.85 分。甲加时间 14.30 和成本 18.00，乙加 14.50 和 17.76。分别求和。'
    },
    {
      label: '综合优先', options: ['甲', '乙', '并列'], answer: names(winners.total),
      why: '甲领先 0.04 分。两案都是 A 级，回看未舍入总分。'
    },
    {
      label: '主动最短', options: ['甲', '乙', '并列'], answer: names(winners.active),
      why: '乙每天只需主动 8 分钟。对照主动一栏，等待单独折算。'
    },
    {
      label: '给自己的下周留哪案？', options: ['只留甲', '只留乙', '都保留'], answer: '都保留',
      why: '两案各胜一项，省钱日选甲，加班日选乙。不要只按综合分删去省时方案。'
    },
    {
      label: '保留依据', options: ['乙更快也更省钱', '甲日省 0.40 元，乙日省 2 分钟', '甲更快也更省钱'],
      answer: '甲日省 0.40 元，乙日省 2 分钟',
      why: '乙每天多花 0.40 元，少动手 2 分钟。分别对照日均开销和主动分钟。'
    },
    {
      label: '仅主动变慢 20%', options: ['甲领先', '并列 89.95 分', '乙领先'],
      answer: '并列 ' + match.slow.results[0].displayTotal + ' 分',
      why: '甲、乙分别折算 14 和 11.6 分钟，乙省出的 0.24 分刚好抵消成本分差，两者并列。'
    },
    {
      label: 'Pareto 前沿', options: ['只有甲', '甲和乙', '只有乙'], answer: names(frontier).replace('、', '和'),
      why: '逐项对照五维。甲成本分更高，乙便利分更高，没有一案五项都不差且至少一项更好，因此都保留。'
    }
  ],
  review() {
    return `<h2>分类优胜</h2><div class="grid">${Object.entries(categories).map(([key, label]) =>
      `<b>${label} · ${names(winners[key]) || '暂无'}</b>`
    ).join('')}</div>
    <p>批量制作须另核实储存与复热安全、实吃份数和复热口味，两案都没有完整批量记录。</p>
    <p><b>Pareto 前沿 · ${names(frontier)}</b>。乙相对甲 ${diff(match.base.pairs[0].delta)} 分。
      每餐洗具相同，最长一次操作均未记录。两案都需补纤维和钙、减钠。</p>
    ${match.base.results.map((row, i) => `<h2>${names([row.id])} · 日均主动 ${row.metrics.activeMin} 分钟</h2>
      ${scenarioCards(match, i)}`).join('')}
    <p>${match.risks.join('，')}。</p>`
  },
  results: () => match.base.results.map(result => ({ title: names([result.id]), result }))
}

export default {
  number: 10, title: '终极伙食挑战',
  levels: [screen, repair, stress, finale].map(level => ({
    ...level,
    validate(a) {
      const i = level.fields.slice(0, -2).findIndex((_, index) => !a[index])
      return i < 0 ? '' : '请先完成「' + level.fields[i].label + '」'
    }
  }))
}
