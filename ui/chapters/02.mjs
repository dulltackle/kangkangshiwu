import { scoreMeal } from '../../engine/meal.mjs'
import { scoreWeek } from '../../engine/week.mjs'
import { assessEligibility } from '../../engine/eligibility.mjs'
import { improved, rotation } from '../../examples/week.mjs'
import { lunch } from '../lunch.mjs'
import { meal } from '../view.mjs'

const pass = { status: 'pass' }
const lunchNote = '<p>一人午餐 · 计划份额 1/3 · 全天目标 1,950 kcal</p>'

function bento(safety, options) {
  const plan = lunch(options)
  plan.versions.rice.safety = safety
  return scoreMeal(plan)
}

const boxes = [
  { title: '甲盒', result: bento({ status: 'reject', reasons: ['已确认生熟交叉污染'] }, { yuan: 3, active: 2, count: 2 }) },
  { title: '乙盒', result: bento({ status: 'pending', reasons: ['冷藏过程不明'] }) },
  { title: '丙盒', result: bento(pass) }
]
const safetyTags = { reject: '淘汰', pending: '待验证', pass: '通过安全项' }

const calcium = [660, 800, 800, 800, 800, 800, 800]
const calciumMean = calcium.reduce((sum, mg) => sum + mg, 0) / calcium.length

function reviewedWeek(review, reheated = 7, dailyCalcium = 800) {
  const gate = assessEligibility({
    scope: 'week', origin: 'game',
    days: [{ meals: [{ versionId: '现做版' }, { versionId: '复热版' }] }],
    versions: {
      现做版: { safety: pass, tastings: [{ taste: 9 }] },
      复热版: { safety: pass, tastings: [{ taste: reheated }] }
    }
  }, pass)
  const plan = structuredClone(improved)
  plan.review = review
  const nutrition = plan.summary.nutrition
  nutrition.full = nutrition.full.filter(key => key !== 'minerals')
  nutrition.calcium = dailyCalcium
  nutrition.otherMineralsFull = true
  plan.summary.experience = {
    ...rotation.summary.experience, taste: gate.taste,
    tasteGate: { status: gate.status, reasons: gate.reasons }
  }
  return scoreWeek(plan)
}

const weeks = [
  { title: '甲案', result: reviewedWeek({ status: 'reject', reasons: ['已确认长期重复会超过适用上限'] }) },
  { title: '乙案', result: reviewedWeek({ status: 'pass', needsImprovement: true, reasons: ['钙摄入有可修正偏差'] }, 7, calciumMean) },
  { title: '丙案', result: reviewedWeek(pass, 5) },
  { title: '丁案', result: reviewedWeek(pass, 6) }
]

function untried(safety) {
  const plan = lunch()
  plan.versions.rice = { safety, tastings: [] }
  return scoreMeal(plan)
}

const chicken = untried({ status: 'reject', reasons: ['鸡肉中心已确认未熟'] })
const checked = untried(pass)
const tags = { reject: '淘汰', pending: '待验证', pass: '通过' }

function candidate(ingredientYuan, safety) {
  const plan = structuredClone(improved)
  plan.review = pass
  plan.summary.burden.ingredientYuan = ingredientYuan
  plan.summary.experience = { ...rotation.summary.experience, safety }
  return scoreWeek(plan)
}

const entrants = [
  {
    title: '甲 · 鱼饭', meal: 4, detail: '已确认失温',
    result: candidate(8, { status: 'reject', reasons: ['储存失温'] }),
    why: '甲的储存失温已经确认。撤回高分卡，回到安全记录，筛掉被否决的方案。'
  },
  {
    title: '乙 · 豆腐饭', meal: 8, detail: '复热条件不明',
    result: candidate(12, { status: 'pending', reasons: ['复热条件不明'] }),
    why: '乙的复热安全尚不明确，暂缓入榜，先补齐复热记录再核查。'
  },
  {
    title: '丙 · 周轮换', meal: 3, detail: '安全已核，营养偏差可修正',
    result: scoreWeek(rotation),
    why: '丙的门槛均已通过，分项完整。保留入榜资格，再减钠、补纤维和钙。'
  }
]

export default {
  number: 2, title: '高分陷阱',
  levels: [
    {
      title: '便当安全检查',
      goal: '给三盒焖饭贴上安全标签',
      bonuses: ['找出缺失的记录', '决定能否试吃'],
      question: '一盒焖饭分数很高，能抵消已确认的生熟交叉污染吗？',
      prediction: ['高分可以抵消', '先查安全'],
      actual: '高分抵消不了污染。安全核查没通过，分数只能用来分析配方。',
      intro: lunchNote + `<div class="dialog">${meal(0)}<p>三盒焖饭都有以往安全批次的试吃记录。只查这次的安全证据。</p></div>`,
      fields: [
        ...boxes.map(({ title, result }, i) => ({
          label: title, options: Object.values(safetyTags), answer: safetyTags[result.status],
          before: [
            `<small>甲 · 配方得分 ${result.displayTotal}，已确认生熟交叉污染</small>`,
            '<small>乙 · 冷藏过程不明，缺少温度记录</small>',
            '<small>丙 · 制作、储存和复热的安全核查通过</small>'
          ][i],
          why: [
            '已确认生熟交叉污染。撤下甲盒，直接淘汰，不能用高分换入榜资格。',
            '看不到冷藏记录，既不能证明安全，也不能认定失温。贴上待验证标签。',
            '丙的安全记录齐全，检查已通过。给它放行，再看其他门槛。'
          ][i]
        })),
        {
          label: '乙还要查什么？', options: ['口味分', '冷藏温度记录', '食材价格'], answer: '冷藏温度记录',
          why: '口味和价格都不能说明储存是否安全。先补查冷藏时段的温度。'
        },
        {
          label: '乙能现在试吃吗？', options: ['先尝一口', '暂缓试吃'], answer: '暂缓试吃',
          why: '安全状况不能靠尝味道判断，必须先核清本批次的冷藏过程。'
        }
      ],
      results: () => boxes
    },
    {
      title: '一周轮换能留下吗？',
      goal: '逐案判定长期营养或口味',
      bonuses: ['圈出口味分界线', '给乙配补足办法'],
      question: '一周只有一天的钙低于推荐量，这份轮换一定要放弃吗？',
      prediction: ['一次偏低就淘汰', '先看复核结论'],
      actual: '一次偏低要看复核。口味则要分版本看，每款必吃餐都要过线。',
      intro: '<p>四案安全已核，现做和复热两版都必吃，次数相同。甲乙两案均为现做 9 分、复热 7 分。丙丁两案的长期营养已过关。</p>',
      fields: [
        ...weeks.map(({ title, result }, i) => ({
          label: title,
          options: i < 2 ? ['淘汰', '需改良', '待验证'] : ['淘汰', '通过口味项', '待验证'],
          answer: result.status !== 'pass' ? tags[result.status] : result.needsImprovement ? '需改良' : '通过口味项',
          before: [
            '<small>甲 · 补充剂剂量和来源已核，长期重复会超过适用上限，风险严重。</small>',
            `<small>乙 · 一天的钙低于推荐量，复核确认仅有一般偏差。</small>
              <details><summary>展开乙的逐日记录</summary>周一至周日的钙摄入量依次为 ${calcium.join('、')} mg，推荐量为每天 800 mg。</details>`,
            '<small>丙 · 同期实测口味均分，现做 9 分，复热 5 分。</small>',
            '<small>丁 · 同期实测口味均分，现做 9 分，复热 6 分。</small>'
          ][i],
          why: [
            '已确认长期重复会超过适用上限。淘汰原版，改好补充剂方案后重新核查。',
            `展开逐日记录可见，只有一天偏低，日均钙 ${calciumMean} mg。复核确认可修正，保留等级并标记需改良。`,
            '复热版实测口味 5 分，现做版的 9 分不能抵消。单独看这款必吃餐，淘汰原轮换。',
            '复热版实测口味 6 分，恰好 6 分也算通过。核对现做版的 9 分，两版都达标。'
          ][i]
        })),
        {
          label: '口味门槛是哪条？', options: ['高于 6 分', '至少 6 分', '至少 7 分'], answer: '至少 6 分',
          why: '每款必吃版的周期口味均分小于 6 分才淘汰，把 6 分划进通过一侧。'
        },
        {
          label: '怎样补乙的缺口？', options: ['多加酱油', '调整奶量再核钙'], answer: '调整奶量再核钙',
          why: '乙的缺口在钙。按缺口调整奶类份量，再复核日均钙摄入。'
        }
      ],
      results: () => weeks
    },
    {
      title: '两张缺失的试吃单',
      goal: '判断两份未试吃午餐的资格',
      bonuses: ['筛选正式榜', '安排试吃'],
      question: '两份午餐都没尝过，已确认没熟的那份也要等试吃结果吗？',
      prediction: ['两份都先挂起', '先看已知风险'],
      actual: '已知否决优先。缺少试吃记录会留下分数区间，却不会撤销安全否决。',
      intro: lunchNote + '<p>两份都未试吃，营养风险均已核查通过。先找安全证据，再贴资格标签。</p>',
      fields: [
        {
          before: '<details><summary>查看甲的安全记录</summary>鸡肉中心已确认未熟。</details>',
          label: '甲的资格', options: Object.values(tags), answer: tags[chicken.status],
          why: '点开甲的安全记录，鸡肉未熟已经足以否决。先淘汰甲，不等试吃。'
        },
        {
          before: '<small>乙 · 烹饪、储存和复热的安全核查通过。</small>',
          label: '乙的资格', options: Object.values(tags), answer: tags[checked.status],
          why: '乙已确认安全，没有试吃记录不等于口味差。先标待验证，补本人实测口味。'
        },
        {
          label: '谁能上正式榜？', options: ['都移出', '只有乙', '都上榜'],
          answer: value => value === '都移出' && !chicken.rankable && !checked.rankable,
          why: '甲淘汰，乙待验证，两份都没有正式等级。保留诊断分项，把两份都移出正式榜。'
        },
        {
          label: '给谁安排试吃？', options: ['两份都试', '只给乙', '都不试'], answer: '只给乙',
          why: '甲未熟，不能试吃。乙的安全条件已核清，给乙单独安排试吃。'
        }
      ],
      results: () => [{ title: '甲 · 未熟', result: chicken }, { title: '乙 · 安全已核', result: checked }]
    },
    {
      title: '守住榜单入口',
      goal: '选出唯一可入榜的周计划',
      bonuses: ['区分另两案的资格', '判断需改良能否比较'],
      question: '三份周计划都能算到 90 分以上，先看分数还是核查记录？',
      prediction: ['先排最高分', '先按资格筛'],
      actual: '只有丙可以入榜。甲已确定有风险，乙还要补安全证据。',
      intro: '<p>三案同一周、同一目标，长期营养风险已排除。每款必吃版在以往安全批次的口味都合格。对照本周安全记录，只送一张卡上榜。</p>',
      fields: [
        {
          label: '只保留一份周计划',
          options: entrants.map(({ title, meal, result, detail }) => ({
            text: title, meal, detail: `${result.displayTotal} 分 · ${detail}`
          })),
          answer: value => entrants.some(entry => entry.title === value && entry.result.rankable),
          why: value => entrants.find(entry => entry.title === value)?.why ?? '先核对安全记录，排除淘汰和待验证的方案。'
        },
        {
          label: '甲、乙分别贴什么标签？', options: ['甲乙都淘汰', '甲待验证，乙淘汰', '甲淘汰，乙待验证'],
          answer: `甲${tags[entrants[0].result.status]}，乙${tags[entrants[1].result.status]}`,
          why: '未知和已知危险要分开。甲失温应淘汰，乙缺复热记录应标待验证。'
        },
        {
          label: '需改良能否参与比较？', options: ['一定不能', '门槛通过且分数确定就能'], answer: '门槛通过且分数确定就能',
          why: '一般偏差不取消比较资格。丙可保留等级，先补足再长期采用。'
        }
      ],
      results: () => entrants
    }
  ]
}
