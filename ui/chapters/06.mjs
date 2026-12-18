import { assessEligibility } from '../../engine/eligibility.mjs'
import { scoreMeal } from '../../engine/meal.mjs'
import { lunch } from '../lunch.mjs'
import { esc, meal } from '../view.mjs'

const context = '<small>一人午餐 · 份额 1/3 · 全天 1,950 kcal · 安全与营养风险已核查通过。只变试吃记录，其他四项按同一午餐任务单计。</small>'
const rating = value => ['0', '6', '7', '8', '10'].includes(value) ? Number(value) : null

const status = { pass: '门槛通过', reject: '淘汰', pending: '待验证' }
function version(tastings, observedDays, eatenCount) {
  return { origin: 'game', safety: { status: 'pass' }, tastings, observedDays, eatenCount }
}

function scoreVersion(title, record) {
  const plan = lunch()
  plan.days[0].meals[0].versionId = title
  plan.versions = { [title]: record }
  const result = scoreMeal(plan)
  const v = result.versions[title]
  const stats = record.tastings.length > 1 && v.taste != null
    ? `均值 ${+v.taste.toFixed(2)}，最低 ${v.minimumTaste}` : status[result.status]
  return { title: title + ' · ' + stats, result }
}

function gate(title, pair, versions) {
  const days = pair.map(versionId => ({ meals: [{ versionId }] }))
  const result = assessEligibility({ scope: 'week', origin: 'game', days, versions }, { status: 'pass' })
  const mean = result.taste == null ? '均值未知' : '同频均值 ' + result.taste + ' 分'
  return `<h2>${title} · ${status[result.status]}</h2>
    <p>${esc(pair.join(' → '))}，${mean}。${esc(result.reasons.join('。'))}</p>`
}

const notes = {
  title: '吃完还想吃吗？',
  goal: '按餐后记录填好三项体验',
  bonuses: ['算出口味贡献', '补齐额外加餐记录'],
  question: '焖饭很好吃，就一定愿意天天吃吗？',
  prediction: ['都看好不好吃', '还要看饱腹和重复意愿'],
  actual: '好吃、吃完舒服、愿意重复要分别记录。口味最多贡献 4 分，另外两项各 2 分。',
  intro: context + `<div class="dialog">${meal(0)}<p><b>鸡腿焖饭 · 观察 7 天，吃了 3 次</b>
    「好吃，基本能撑到下餐。天天吃会腻，跟别的菜轮换就能坚持。」</p></div>
    <details><summary>翻看体验刻度与计分方法</summary>
    <p>依次看口味、饱腹舒适、长期接受。</p>
    <p>10 分 · 期待下一顿／到下餐前都舒适／愿按当前频率长期吃<br>
    8 分 · 好吃／基本撑到下餐／愿意经常吃<br>
    7 分 · 味道不错／偶尔需要加餐／轮换即可坚持</p>
    体验分 ＝ 口味 × 0.4 ＋ 饱腹舒适 × 0.2 ＋ 长期接受 × 0.2。</details>`,
  fields: [
    { label: '口味', options: ['7', '8', '10'], answer: '8', why: '好吃对应 8 分。先看味道，把饥饿留到下一栏。' },
    { label: '饱腹舒适', options: ['7', '8', '10'], answer: '8', why: '基本撑到下餐对应 8 分，回看餐后感受再填。' },
    { label: '长期接受', options: ['7', '8', '10'], answer: '7', why: '需要轮换才能坚持，找重复意愿刻度的 7 分。' },
    { label: '口味贡献几分？', options: ['1.6', '3.2', '8'], answer: '3.2', why: '好吃记 8 分，乘以 0.4 得 3.2 分。' },
    { label: '另外因饥饿加餐，回填哪些？', options: ['只记营养', '营养、费用、时间'], answer: '营养、费用、时间',
      why: '加餐也有实际负担。除了营养，还要补记费用和时间，放回当天。' }
  ],
  results: a => [scoreVersion('鸡腿焖饭 · 你的记录', version([
    { taste: rating(a[0]), comfort: rating(a[1]), acceptance: rating(a[2]) }
  ], 7, 3))]
}

const methods = ['蒸热版', '咖喱版']
const reheat = {
  title: '昨晚与今天',
  goal: '登记三次现做口味，核对均值、最低与复热资格',
  bonuses: ['补登微波试吃并判断', '换做法再核口味'],
  question: '昨晚现做的焖饭，今天微波复热，口味怎么记？',
  prediction: ['用现做均值', '另开试吃单'],
  actual: '现做、复热分开试吃。改味或换复热方式，也要重新试吃。',
  intro: context + `<div class="dialog">${meal(0)}<p><b>12 月 · 鸡腿焖饭口味便签</b>
    1 日好吃（8 分），4 日能接受（6 分），7 日不错（7 分）。这三次都现做。今天的微波版还没尝。</p></div>
    <p>把便签录入现做版，再填写周期统计。每版看均值是否达到 6 分，最低一次单列提醒。</p>`,
  fields: [
    ...['1', '4', '7'].map((day, i) => ({
      label: day + ' 日现做', options: ['6', '7', '8'], answer: ['8', '6', '7'][i],
      why: day + ' 日便签记了 ' + [8, 6, 7][i] + ' 分，按日期录入，别把均值填进每天。'
    })),
    { label: '现做均值', options: ['6', '7', '8'], answer: '7', why: '三次实吃等权，按（8 ＋ 6 ＋ 7）÷ 3 记 7 分。' },
    { label: '最低一次', options: ['6', '7', '8'], answer: '6', why: '单独看 4 日的 6 分，不用平均值替代。' },
    { label: '微波版未尝时', options: ['沿用现做', '淘汰', '待验证'], answer: '待验证',
      why: '微波版没尝，不能复制现做分，也没有低分证据。保留未知，先待验证。' },
    {
      before: '<p>8 日的新试吃单到了。微波版实测 6 分，先补登再判断。</p><button id="taste">补登微波口味 6 分</button>',
      label: '补登后口味项', options: ['通过', '淘汰', '待验证'],
      answer: (v, a) => a.tried && v === '通过',
      why: (_, a) => a.tried ? '6 分恰好过线。饱腹与长期接受仍未知，先保留分数区间。' : '先点试吃单补登，再按 6 分门槛判断。'
    },
    {
      before: '<p>再试一种新做法，看看能否沿用这张试吃单。</p><div class="choices"><button id="steam">换成蒸热</button><button id="curry">改成咖喱味</button></div><p id="recipe"></p>',
      label: '换做法后口味项', options: ['通过', '淘汰', '待验证'],
      answer: (v, a) => a.tried && methods.includes(a.method) && v === '待验证',
      why: (_, a) => !a.tried || !methods.includes(a.method) ? '先补登微波试吃，再点一种新做法。' :
        '复热方式或味道变了，新版没有试吃。改回待验证，原版记录单独保留。'
    }
  ],
  bind(root, a, change) {
    const taste = root.querySelector('#taste')
    taste.onclick = () => change({ tried: true })
    taste.disabled = !!a.tried
    if (a.tried) taste.textContent = '已登微波口味 6 分'
    for (const [i, id] of ['steam', 'curry'].entries()) {
      const button = root.querySelector('#' + id)
      button.disabled = !a.tried
      button.setAttribute('aria-pressed', a.method === methods[i])
      button.onclick = () => change({ method: methods[i] })
    }
    if (methods.includes(a.method)) root.querySelector('#recipe').textContent = a.method + ' · 尚无试吃'
  },
  results: a => [
    scoreVersion('现做', version([1, 4, 7].map((day, i) => ({ date: '2026-12-0' + day, taste: rating(a[i]) })))),
    scoreVersion('微波版未尝', version([])),
    ...a.tried ? [scoreVersion('微波版补登', version([{ date: '2026-12-08', taste: 6 }]))] : [],
    ...methods.includes(a.method) ? [scoreVersion(a.method, version([]))] : []
  ]
}

const dishes = {
  鲜虾饭: version([{ taste: 9 }]), 豆腐饭: version([{ taste: 5 }]),
  番茄蛋饭: version([{ taste: 6 }]), 新味豆腐饭: version([])
}
const original = ['鲜虾饭', '豆腐饭']
const replacements = [
  { text: '番茄蛋饭', meal: 5, detail: '实测 6 分' },
  { text: '新味豆腐饭', meal: 8, detail: '改辣度，尚未尝过' }
]
const replaced = a => replacements.some(d => d.text === a[2])

const trap = {
  title: '平均 7 分的陷阱',
  goal: '审查两款必吃餐的轮换资格',
  bonuses: ['留下合格的一款', '替换第二餐，让两款都通过'],
  question: '两款必吃午餐同样常吃，平均口味 7 分，够了吗？',
  prediction: ['平均过线就行', '要看每一款'],
  actual: '同版看周期均值，不同必吃版各过 6 分门槛。9 分不能抵消 5 分。',
  intro: context + `<div class="grid">
    <div class="dialog">${meal(7)}<p><b>第一餐 · 鲜虾饭</b>实测口味 9 分</p></div>
    <div class="dialog">${meal(8)}<p><b>第二餐 · 豆腐饭</b>实测口味 5 分</p></div></div>
    <p>两餐交替，每款都必须吃。先判原轮换，再替换第二餐，单独复核新组合。</p>`,
  fields: [
    { label: '原轮换能入选吗？', options: ['放行', '淘汰', '待验证'], answer: '淘汰',
      why: '豆腐饭实测 5 分，低于 6 分。已有明确否决，要淘汰原组合，再单查每一款。' },
    { label: '哪份能单独保留？', options: original, answer: '鲜虾饭',
      why: '9 分的鲜虾饭本身过线，可以保留，再为第二餐找一份合格搭档。' },
    { label: '替换第二餐', options: replacements, answer: '番茄蛋饭',
      why: '改辣度后要重新试吃。换上已尝过的番茄蛋饭，6 分也能过线。' }
  ],
  review: a => gate('原轮换', original, dishes) + (replaced(a) ? gate('替换后', ['鲜虾饭', a[2]], dishes) : ''),
  results: a => original.concat(replaced(a) ? [a[2]] : []).map(id => scoreVersion(id, dishes[id]))
}

const menu = [
  { text: '鸡腿饭', meal: 0, detail: '7 天吃 3 次' },
  { text: '牛肉面', meal: 6, detail: '7 天吃 2 次' },
  { text: '咖喱饭', meal: 11, detail: '6 天吃 3 次' },
  { text: '香菇饭', meal: 17, detail: '已验证 · 长期 8 分' }
]
const candidates = menu.slice(0, 3).map(d => d.text)
const required = ['鸡腿饭', '香菇饭']

function records(a) {
  const note = value => [{ taste: 8, comfort: 8, acceptance: rating(value) }]
  return {
    鸡腿饭: version(note(a[0]), 7, 3),
    牛肉面: version(note(a[1]), 7, 2),
    咖喱饭: version(note(a[2]), 6, 3),
    香菇饭: version(note('8'), 14, 5)
  }
}

const calendar = {
  title: '排一组能坚持的轮换',
  goal: '填好长期接受度，再排两天不同的午餐',
  bonuses: ['找出少一次的版本', '找出少一天的版本'],
  question: '同一版吃过 3 次，就能记初步长期接受度吗？',
  prediction: ['吃到三次就够', '还得看观察天数'],
  actual: '同一版本至少观察 7 天、实吃 3 次，才能记录初步长期接受度。少一项都先留未知。',
  intro: context + `<p>四款口味和饱腹舒适都是 8 分。前三款的笔记都写着「轮换能坚持」（7 分）。
    核对同版观察天数和实吃次数，给证据够的记分，其余留未知。</p>
    <details><summary>查看观察日历与记录规则</summary>
    三份记录各自从第 1 天算起。鸡腿饭在第 1、4、7 天吃，牛肉面在第 1、7 天吃，咖喱饭在第 1、4、6 天吃。
    首尾都算，至少跨 7 天且同版吃过 3 次才可记分。香菇饭已观察 14 天，吃过 5 次。</details>`,
  fields: [
    ...menu.slice(0, 3).map(({ text, detail }, i) => ({
      label: text + ' · ' + detail, options: ['7', '0', '未知'], answer: i === 0 ? '7' : '未知',
      why: [
        '首尾都算刚好 7 天，同版也已吃 3 次。可按笔记记 7 分。',
        '观察够 7 天，少吃 1 次。留未知，0 分表示拒绝再吃。',
        '虽然吃了 3 次，观察还差 1 天。继续观察，暂时留未知。'
      ][i]
    })),
    {
      before: '<h2>把两份午餐排进下周</h2><p>一份选有充分记录的新品，另一份搭配已验证的香菇饭。两天都要有长期分，顺序不限。</p>',
      label: '周一午餐', options: menu, answer: v => required.includes(v),
      why: '先在鸡腿饭和香菇饭中选一款。牛肉面与咖喱饭还缺长期记录。'
    },
    { label: '周二午餐', options: menu, answer: (v, a) => required.includes(v) && v !== a[3],
      why: '两天要换菜。让鸡腿饭与香菇饭轮流上桌，两版都能核实长期接受度。' },
    { label: '哪款少吃 1 次？', options: candidates, answer: '牛肉面',
      why: '牛肉面吃了 2 次，离 3 次还差 1 次。看实吃次数。' },
    { label: '哪款还差 1 天？', options: candidates, answer: '咖喱饭',
      why: '咖喱饭从 1 日到 6 日只观察了 6 天。看首尾日期。' }
  ],
  review(a) {
    const versions = records(a)
    const pair = [a[3], a[4]]
    if (!pair.every(id => typeof id === 'string' && Object.hasOwn(versions, id))) return '<p>先排满两天，再核对轮换。</p>'
    return gate('两日轮换', pair, versions) + '<p>这里只核对必吃版口味。还要看下面的长期记录是否满足排餐要求。</p>'
  },
  results: a => Object.entries(records(a)).map(([id, record]) => {
    const row = scoreVersion(id, record)
    const value = row.result.versions[id].acceptance
    row.title = id + ' · 长期接受' + (value == null ? '未知' : ' ' + value + ' 分')
    return row
  })
}

export default { number: 6, title: '好吃才有用', levels: [notes, reheat, trap, calendar] }
