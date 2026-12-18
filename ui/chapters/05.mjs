import { plate, ledger, checklist, bindList } from './ledger.mjs'
import { scoreBurden } from '../../engine/burden.mjs'

const note = '<small>一份午餐 · 计划份额 1/3 · 食材 4.50 元、能源 0.50 元。洗碗前动手 3 分钟。</small>'
const tools = { pot: '内胆', lid: '锅盖', cutlery: '一套餐具', again: '盛饭再记内胆' }

function wash(items, minutes, difficulty = ['oil'], areas = []) {
  return {
    wash: { items, difficulty, areas },
    time: [{ kind: 'active', minutes: 3 }, { kind: 'active', minutes, task: 'wash' }]
  }
}

function shared() {
  return scoreBurden({
    scope: 'meal', share: 1 / 3,
    batches: { pot: { eatenPortions: 2, burden: wash(['锅', '盖', '铲'], 2) } },
    days: [{ meals: [{ portions: 1, batchId: 'pot', burden: { wash: { items: [], difficulty: [], areas: [] } } }] }]
  }).metrics.washCount
}

const bowl = {
  title: '内胆兼餐碗', goal: '勾出这餐实际洗的每件工具',
  bonuses: ['比较另拿餐碗的件数', '分摊另一批共用工具'],
  question: '内胆煮饭又盛饭，洗具要算两件吗？',
  prediction: ['盛饭再记一次', '看实际洗几遍'], actual: '同一内胆用两次，最后一起洗一次，只记一件。',
  intro: note + '<p>原版另用餐碗。改版用内胆直接吃，饭后洗了内胆、锅盖和一套餐具，各洗一次。两版都只遇到油膜，洗了 1 分钟。</p>',
  work: a => checklist('改版 · 勾出要记账的清洗', tools, a),
  bind: bindList,
  fields: [
    { label: '比另拿餐碗少洗几件？', options: ['0 件', '1 件', '2 件'] },
    { before: '<p>另有一批共用锅、盖、铲，各洗一次，实吃两份。</p>', label: '共用工具每份分到几件？', options: ['1 件', '1.5 件', '3 件'] }
  ],
  checks(a) {
    const portion = shared()
    return [
      { label: '清点', value: Object.keys(tools).filter(key => a[key]).map(key => tools[key]).join('、') || '未勾选',
        ok: a.pot && a.lid && a.cutlery && !a.again,
        why: '同一内胆只洗一次，去掉重复记录。内胆、锅盖、一套餐具各勾一次，共 3 件。' },
      { label: '少洗', value: a[0], ok: a[0] === '1 件', why: '原版另洗一只碗，从 4 件变成 3 件，省下 1 件。' },
      { label: '批次分摊', value: a[1], ok: a[1] === portion + ' 件',
        why: `共用工具每份 ${portion} 件。按实吃份数分，3 ÷ 2 的结果保留小数。` }
    ]
  },
  review(a) {
    const items = Object.keys(tools).filter(key => a[key]).map(key => key === 'again' ? '内胆' : tools[key])
    return ledger(plate(wash(['内胆', '锅盖', '一套餐具', '餐碗'], 1)), plate(wash(items, 1)))
  }
}

const stains = [
  ['oil', '油膜', '难度', '油膜增加清洗难度，把它归入难度。'],
  ['scrub', '粘附需刷', '难度', '要用力刷洗，另记一类难度。'],
  ['counter', '台面', '区域', '台面是额外擦拭的区域，归入区域。'],
  ['sink', '水槽', '区域', '水槽也是额外清理的区域，和台面合计一类。'],
  ['stove', '灶台', '区域', '灶台与设备内壁同属另一个清理区域。']
]
const bins = ['难度', '区域']
function stainsReport(difficulty, areas) {
  return plate(wash(['锅', '铲', '一套餐具'], 2, difficulty, areas))
}

const zones = {
  title: '油膜与灶台', goal: '给五张卡分类，合并同一区域',
  bonuses: ['试加浸泡', '再加拆洗密封圈'],
  question: '台面和水槽都擦过，环境要扣几次？',
  prediction: ['台面水槽各扣一次', '两处合并扣一次'], actual: '台面和水槽属于同一区域。连同灶台，环境扣两次。',
  intro: note + `<p>原版只记洗锅、铲和一套餐具，共 2 分钟。补录两种污渍和三处额外擦洗。点卡后点分类，也可直接拖入。</p>
    <small>难度从 4 分起，每类扣 1 分。环境从 3 分起，每个区域扣 1 分。</small>`,
  work: a => `<div class="choices">${stains.map(([key, name]) =>
    `<button draggable="true" data-stain="${key}" aria-label="${name}" aria-pressed="${a.selected === key}">
      ${name}<small>${bins.find(bin => bin === a[key]) ?? '待归类'}</small></button>`).join('')}</div>
    <fieldset><legend>放入分类</legend><div class="choices">${bins.map(bin =>
      `<button data-bin="${bin}">${bin}</button>`).join('')}</div></fieldset>`,
  bind(root, a, change) {
    for (const card of root.querySelectorAll('[data-stain]')) {
      const key = card.dataset.stain
      card.onclick = () => change({ selected: key })
      card.ondragstart = e => e.dataTransfer.setData('text/plain', key)
    }
    for (const button of root.querySelectorAll('[data-bin]')) {
      function place(key) {
        if (stains.some(([id]) => id === key)) change({ [key]: button.dataset.bin, selected: null })
        else root.querySelector('[role=alert]').textContent = '请先点一张待分类的卡片。'
      }
      button.onclick = () => place(a.selected)
      button.ondragover = e => e.preventDefault()
      button.ondrop = e => { e.preventDefault(); place(e.dataTransfer.getData('text/plain')) }
    }
  },
  fields: [
    { label: '涉及几个清理区域？', options: ['1 个', '2 个', '3 个'], answer: '2 个',
      why: '台面和水槽属于同一区域，灶台另算一个。环境从 3 分扣到 1 分。' },
    { label: '加上浸泡后难度分', options: ['1 分', '2 分', '3 分'], answer: '1 分',
      why: '油膜与刷洗之外，还要浸泡，三类共扣 3 分。' },
    { label: '再加拆洗密封圈后难度分', options: ['0 分', '1 分', '2 分'], answer: '0 分',
      why: '拆洗密封圈为第四类，难度分最低为 0。' }
  ],
  checks(a) {
    return [
      ...stains.map(([key, label, bin, why]) => ({ label, value: a[key], ok: a[key] === bin, why })),
      ...zones.fields.map(({ label, answer, why }, i) => ({ label, value: a[i], ok: a[i] === answer, why }))
    ]
  },
  review(a) {
    const group = bin => stains.filter(([key, , type]) => type === bin && a[key] === bin).map(([key]) => key)
    const soak = ['oil', 'scrub', 'soak']
    const points = types => stainsReport(types, []).parts.burden.difficulty[0]
    return `<p>改版只录入正确分类的项目。完整记录另试 · 浸泡后 ${points(soak)} 分，再拆洗密封圈后 ${points([...soak, 'disassemble'])} 分。</p>` +
      ledger(stainsReport([], []), stainsReport(group('难度'), group('区域')))
  }
}

function oily(minutes) {
  return plate(wash(['锅', '铲'], minutes, ['oil', 'oil']))
}

const oil = {
  title: '油锅和油铲', goal: '核对油膜扣分，把洗碗时间放对地方',
  bonuses: ['核查 1 分钟目标', '比较缩短洗碗时间后的清洗分'],
  question: '锅和铲都沾了油，同次制作要扣两次难度分吗？',
  prediction: ['两件就扣两次', '按负担种类扣'], actual: '同次制作的油膜只扣 1 分，洗碗计时另入动手。',
  intro: note + '<p>原版只洗锅和铲，共用 2 分钟。两件都有明显油膜，没遇到其他负担。</p>',
  work: a => `<small>计时单 · 动手 3 分钟${a[1] === '动手时间' ? ' ＋ 洗碗 2 分钟' : ''}　清洗单 · 油膜${a[1] === '额外扣清洗分' ? ' ＋ 洗碗 2 分钟' : ''}</small>`,
  fields: [
    { label: '油膜扣几分？', options: ['0 分', '1 分', '2 分'], answer: value => value === (4 - oily(2).parts.burden.difficulty[0]) + ' 分',
      why: '锅和铲是两件工具，但只出现油膜一类难度，按种类去重。' },
    { label: '洗碗 2 分钟放哪？', options: ['额外扣清洗分', '动手时间'], answer: '动手时间',
      why: '清洗只看件数、难度和区域。把 2 分钟移回动手，和做饭时间相加。' },
    { label: '这次在 1 分钟内洗完了吗？', options: ['是', '没有'], answer: value => value === (oily(2).metrics.withinMinute ? '是' : '没有'),
      why: '实测用时 2 分钟，超过 1 分钟目标，单独报告这项结果。' },
    { label: '只把洗碗缩短到 1 分钟，清洗分怎么变？', options: ['升高', '不变', '降低'], answer: '不变',
      why: '下方改版只改变洗碗时间，件数、难度、区域都没变。对照时间分差。' }
  ],
  review: () => '<p>按正确归属复算 · 原版洗 2 分钟，改版洗 1 分钟。</p>' + ledger(oily(2), oily(1))
}

function serve(choice) {
  const raw = choice === '未洗的生肉碗'
  const dish = raw ? '生肉碗' : choice === '复用熟食盘' ? '熟食盘' : '餐碗'
  return plate(wash(['生肉碗', '熟食盘', '一套餐具', dish], dish === '餐碗' ? 2 : 1), null,
    raw ? '未清洗的生肉碗接触熟食，已确认生熟交叉污染。' : null)
}

const reuse = {
  title: '少洗一件的代价', goal: '安全盛放熟食，最多洗 3 件',
  bonuses: ['算出数量分变化', '比较两次计时的便利分'],
  question: '复用容器能少洗一件，清洗分更高就能过关吗？',
  prediction: ['只看清洗分', '还要核查安全'], actual: '未洗生肉碗接触熟食会被淘汰。复用熟食盘能安全省下一只碗。',
  intro: note + `<p>原版要洗生肉碗、熟食盘、一套餐具，另拿餐碗盛饭，共洗 2 分钟。复用任一容器只洗 1 分钟。两种计时都只有油膜一类难度。</p>
    <details><summary>查数量与时间规则</summary>前两件得 5 分，每多一件少 1 分，最低 0 分。午餐折算分钟乘 3 查曲线，日均 10～15 分钟之间，每多 1 分钟少 0.1 分。</details>`,
  initial: () => ({ 0: '另拿餐碗' }),
  fields: [
    { label: '把熟食盛在哪里？', options: ['另拿餐碗', '未洗的生肉碗', '复用熟食盘'],
      answer(value) {
        const result = serve(value)
        return result.status === 'pass' && result.metrics.washCount <= 3
      },
      why: value => value === '未洗的生肉碗'
        ? '未洗的生肉碗接触熟食，生熟交叉污染使改版淘汰。撤回这一项，改用熟食盘。'
        : '另拿餐碗仍要洗 4 件。复用熟食盘，和生肉碗分开，就能减至 3 件。' },
    { label: '数量分怎么变？', options: ['3 分到 4 分', '4 分到 5 分', '不变'], answer: '3 分到 4 分',
      why: '原版 4 件得 3 分。少洗一件，改版 3 件得 4 分。' },
    { label: '仅按洗碗计时差，便利分怎么变？', options: ['不变', '增加 1 分', '增加 0.30 分'], answer: '增加 0.30 分',
      why: '每份从 5 分钟缩短到 4 分钟，按计划份额换成日均 15 和 12 分钟。时间分增加 0.30，便利也增加 0.30。' }
  ],
  review: a => ledger(serve('另拿餐碗'), serve(a[0]))
}

export default { number: 5, title: '洗碗地狱', levels: [bowl, zones, oil, reuse] }
