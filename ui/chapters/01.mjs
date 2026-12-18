import { scoreMeal } from '../../engine/meal.mjs'
import { lunch } from '../lunch.mjs'

const labels = ['营养健康', '制作便利', '经济成本', '清洗便利', '口味与体验']
const weights = ['35', '25', '20', '12', '8']
const common = '<p>一人午餐 · 计划份额 1/3 · 全天目标 1,950 kcal</p>'

function contribution(slot, nutrition) {
  return scoreMeal({
    ...lunch(), evidence: {},
    days: [{ meals: [{ slot, id: slot, complete: false, portions: 1, versionId: 'rice', nutrition, burden: {} }] }]
  })
}

const mainDish = { text: '鸡腿蔬菜焖饭', meal: 0, detail: '午餐 · 完整一餐' }

export default {
  number: 1, title: '第一顿饭', levels: [
    {
      title: '给午餐分配 100 分',
      goal: '给五项分数配上满分牌，每张只用一次',
      bonuses: ['找出最高权重', '展开明细，算出时间之外的便利上限'],
      question: '100 分里，哪一项最重？',
      prediction: labels, actual: '营养健康占 35 分，权重最高。',
      intro: common + '<p>从下面的分值中各选一张。给另一项选同一张时，牌会跟着移动。全部放好再看看加星挑战。</p>',
      fields: [
        ...labels.map((label, i) => ({
          label, options: ['8', '12', '20', '25', '35'], answer: weights[i], unique: 'weights',
          why: [
            '营养八项合计占 35 分，给它最大的一张。',
            '便利和清洗分别计分。制作便利含时间 15 分等四项，合计 25 分。',
            '每天等效成本不超过 10 元可拿满 20 分。把 20 分牌放在这里。',
            '便利和清洗分别计分。清洗看件数、难度和环境，合计 12 分。',
            '口味占 4 分，饱腹和长期接受各占 2 分，一共 8 分。'
          ][i]
        })),
        { label: '哪项权重最高？', options: labels, answer: labels[0], why: '对照五条刻度，营养健康的满分最高。' },
        {
          before: '<details id="breakdown"><summary>展开便利分明细</summary>时间最多 15 分，操作 4 分，采购储存 3 分，决策容错 3 分。</details>',
          label: '时间之外最多几分？', options: ['8', '10', '15'],
          answer: (value, a) => value === '10' && a.read,
          why: (_, a) => !a.read ? '先展开明细，再加总时间以外的三项。' : '扣掉时间上限，操作、采购储存和决策容错合计 4 ＋ 3 ＋ 3 ＝ 10 分。'
        }
      ],
      bind(root, a, change) {
        const details = root.querySelector('#breakdown')
        details.open = !!a.read
        details.ontoggle = () => {
          if (details.open && !a.read) change({ read: true }, false)
        }
      },
      results: () => [{ title: '鸡腿蔬菜焖饭 · 午餐任务单', result: scoreMeal(lunch()) }]
    },
    {
      title: '哪份能进入午餐榜？',
      goal: '选出一份完整的同份额午餐',
      bonuses: ['分清早餐与午餐', '把加餐归回当天'],
      question: '这四份都通过了安全、营养风险和口味核查，能一起比吗？',
      prediction: ['都能参加', '先看餐次和完整性'],
      actual: '单看资格不够。先筛完整午餐，再锁定同一计划份额。',
      intro: common + '<p>星星留了四份餐单。两份正餐的计划份额相同，另外两份只记录单品贡献。请选择一张送入午餐席。</p>',
      fields: [
        {
          label: '送入午餐席',
          options: [
            { text: '清炒青菜', meal: 1, detail: '配菜 · 蔬菜 180 g' },
            { text: '燕麦牛奶蛋', meal: 3, detail: '早餐 · 完整一餐' },
            mainDish,
            { text: '苹果切片', meal: 2, detail: '加餐 · 鲜果 120 g' }
          ],
          answer: mainDish.text,
          why: value => ({
            清炒青菜: '配菜只能记贡献，先配上主食和蛋白质来源，再看整份午餐。',
            苹果切片: '加餐要归入当天，不能代替午餐。换一张完整的午餐卡。',
            燕麦牛奶蛋: '早餐单独比较，计划份额相同也要先按餐次分组。',
            鸡腿蔬菜焖饭: '完整午餐，符合 1/3 的计划份额，可以参加本轮比较。'
          })[value] ?? '按卡片上的餐次和完整性选出午餐。'
        },
        {
          label: '早餐为什么另比？', options: ['餐次不同', '食材不同', '有牛奶'], answer: '餐次不同',
          why: '早餐和午餐的用途不同，换成同餐次再比较，食材不必相同。'
        },
        {
          label: '把苹果放在哪里？', options: ['当天加餐', '午餐榜', '不计入'], answer: '当天加餐',
          why: '加餐照样贡献营养，也有费用和用时，要记入当天。'
        }
      ],
      results: a => {
        const rows = [{ title: mainDish.text, result: scoreMeal(lunch()) }]
        if (a[0] === '清炒青菜') rows.unshift({ title: a[0], result: contribution('side', { vegetables: 180, energy: 75, protein: 3 }) })
        if (a[0] === '苹果切片') rows.unshift({ title: a[0], result: contribution('snack', { fruit: 120, energy: 60 }) })
        return rows
      }
    },
    {
      title: '便宜就一定赢吗？',
      goal: '两餐都合格，选综合分高的',
      bonuses: ['找出成本分差', '算出净分差'],
      question: '午餐的成本拿到满分，总分就一定领先吗？',
      prediction: ['便宜的胜出', '还得看其他分项'],
      actual: '乙的营养优势抵过了成本劣势，综合领先 3 分。',
      intro: common + '<p>两份焖饭换了配料，制作便利、清洗便利、口味与体验得分相同。两餐都已通过核查，试着把不同的两项放在一起比。</p>',
      fields: [
        {
          label: '哪份综合分高？',
          options: [
            { text: '甲餐', detail: '营养 25 分 · 成本 20 分', meal: 0 },
            { text: '乙餐', detail: '营养 30 分 · 成本 18 分', meal: 0 },
            '并列'
          ],
          answer: '乙餐',
          why: '甲的成本多 2 分，营养少 5 分。把两项相加，甲得 45 分，乙得 48 分。'
        },
        {
          label: '甲的成本分高多少？', options: ['2 分', '3 分', '5 分'], answer: '2 分',
          why: '单看成本，甲比乙多 20 − 18 ＝ 2 分。'
        },
        {
          label: '乙最终领先多少？', options: ['2 分', '3 分', '5 分', '7 分'], answer: '3 分',
          why: '其余三项相同，乙的净优势是 5 − 2 ＝ 3 分。'
        }
      ],
      results: () => [
        { title: '甲餐 · 省钱版', result: scoreMeal(lunch({ yuan: 3, points: 25 })) },
        { title: '乙餐 · 加料版', result: scoreMeal(lunch()) }
      ]
    },
    {
      title: '午休有限',
      goal: '最多 5 元、主动 4 分钟、清洗 3 件',
      bonuses: ['找出乙的超限项', '找出丙的超限项'],
      question: '午休只有一小会儿，你打算先挑哪一份？',
      prediction: ['最快的一份', '最便宜的一份', '同时满足三条限制的'],
      actual: '甲刚好卡在三条上限，都算满足。总分再高也不能替代本关约束。',
      intro: common + '<p>三份焖饭都通过核查。午休的预算、动手时间和洗具上限必须同时守住，先逐项核对，再送出午餐。</p>',
      fields: [
        {
          label: '选一份午餐',
          options: [
            { text: '甲', detail: '5 元 · 主动 4 分钟 · 3 件', meal: 0 },
            { text: '乙', detail: '4 元 · 主动 6 分钟 · 2 件', meal: 0 },
            { text: '丙', detail: '6 元 · 主动 3 分钟 · 2 件', meal: 0 }
          ],
          answer: '甲',
          why: value => ({
            甲: '5 元、主动 4 分钟、3 件，三项都在上限内。',
            乙: '预算、洗具达标，主动 6 分钟比上限多用 2 分钟。保留其他限制，重选 4 分钟以内的。',
            丙: '时间、洗具达标，花了 6 元，比预算多花 1 元。保留其他限制，重选不超过 5 元的。'
          })[value] ?? '逐项对照上限，等于上限也算通过。'
        },
        {
          label: '乙违反了哪条？', options: ['主动时间', '预算', '洗具件数'], answer: '主动时间',
          why: '乙只超时，主动 6 分钟超过 4 分钟上限。'
        },
        {
          label: '丙违反了哪条？', options: ['主动时间', '预算', '洗具件数'], answer: '预算',
          why: '丙只超支，6 元超过了 5 元预算。'
        }
      ],
      results: () => [
        { title: '甲 · 恰好达标', result: scoreMeal(lunch()) },
        { title: '乙 · 超时', result: scoreMeal(lunch({ yuan: 4, active: 6, count: 2 })) },
        { title: '丙 · 超支', result: scoreMeal(lunch({ yuan: 6, active: 3, count: 2 })) }
      ]
    }
  ]
}
