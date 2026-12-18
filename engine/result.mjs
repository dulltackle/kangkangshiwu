import { scoreNutrition } from './nutrition.mjs'
import { scoreBurden } from './burden.mjs'
import { assessEligibility } from './eligibility.mjs'

const grades = [[95, 'S'], [90, 'A'], [80, 'B'], [70, 'C'], [60, 'D'], [0, 'E']]
const gradeOf = points => grades.find(([minimum]) => points >= minimum)[1]

function display([low, high]) {
  const formatted = value => {
    const short = value.toFixed(2)
    return gradeOf(Number(short)) === gradeOf(value) ? short : String(value)
  }
  return low === high ? formatted(low) : formatted(low) + '～' + formatted(high)
}

const dimensions = {
  nutrition: ['营养健康', 35], convenience: ['制作便利', 25], cost: ['经济成本', 20],
  cleaning: ['清洗便利', 12], experience: ['口味与体验', 8]
}
const components = {
  energy: ['能量', 5], protein: ['蛋白质', 5], macros: ['脂肪与碳水', 4], fiber: ['膳食纤维', 3],
  vitamins: ['维生素', 5], minerals: ['矿物质', 5], structure: ['食物结构', 4], limits: ['限制项', 4]
}

function largestGaps(scores, maxima) {
  const losses = []
  for (const [key, [low, high]] of Object.entries(scores)) {
    const [label, maximum] = maxima[key]
    if (low === high && low < maximum) losses.push({ key, label, points: maximum - low })
  }
  const largest = Math.max(...losses.map(loss => loss.points))
  return losses.filter(loss => largest - loss.points < 1e-12)
}

export function finishScore(plan, nutrition, burden, eligibility) {
  const scores = { ...nutrition.scores, ...burden.scores, ...eligibility.scores }
  const total = [0, 1].map(i => Object.values(scores).reduce((sum, range) => sum + range[i], 0))
  const displayScores = Object.fromEntries(Object.entries(scores).map(([key, range]) => [key, display(range)]))
  const pending = [...new Set([...eligibility.pending, ...nutrition.pending, ...burden.pending])]
  const trace = [...eligibility.trace, ...nutrition.trace, ...burden.trace, {
    section: '7', formula: '五项分数上下界分别相加，按未舍入总分划级', scores, total
  }]
  const fields = Object.values(eligibility.evidence)
  const evidenceLevel = fields.length && fields.every(field => field?.kind === 'measured') ? 'measured' : 'estimated'
  const rankable = eligibility.status === 'pass' && total[0] === total[1]
  return {
    ...eligibility, origin: plan.origin, evidenceLevel, scores, total, displayScores, displayTotal: display(total), pending, trace,
    grade: rankable ? gradeOf(total[0]) : null, rankable, metrics: burden.metrics, gaps: nutrition.gaps,
    largestGaps: largestGaps(scores, dimensions), largestNutritionGaps: largestGaps(nutrition.parts, components),
    daily: nutrition.daily, risk: nutrition.risk, structure: nutrition.structure, average: nutrition.average,
    parts: { nutrition: nutrition.parts, burden: burden.parts }, nutrition, burden, eligibility
  }
}

export function scorePlan(plan, scenario) {
  const nutrition = scoreNutrition(plan)
  if (!nutrition.ok) return nutrition
  const burden = scoreBurden(plan, scenario)
  if (!burden.ok) return burden
  const eligibility = assessEligibility(plan, nutrition.risk)
  if (!eligibility.ok) return eligibility
  return finishScore(plan, nutrition, burden, eligibility)
}
