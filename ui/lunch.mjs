import { riceMeal } from '../examples/meal.mjs'
import { vitamins, minerals } from '../engine/nutrition-reference.mjs'

export function lunch({ yuan = 5, active = 4, count = 3, points = 30 } = {}) {
  const plan = structuredClone(riceMeal)
  const meal = plan.days[0].meals[0]
  const ratio = points === 25 ? 0.2 : 0.5
  for (const [key, target] of Object.entries({ ...vitamins, ...minerals })) {
    meal.nutrition[key] = target * plan.share * ratio
  }
  Object.assign(meal.nutrition, {
    fiber: points === 25 ? 25 / 9 : 9, linoleic: 4, ala: 0.6, transFat: 0, sodium: 600
  })
  delete meal.burden.weightedMin
  meal.burden.costs = [{ kind: 'ingredient', yuan: yuan - 0.5 }, { kind: 'energy', yuan: 0.5 }]
  meal.burden.time = [{ kind: 'active', minutes: active - 1 }, { kind: 'active', minutes: 1, task: 'wash' }]
  meal.burden.wash.items = meal.burden.wash.items.slice(0, count)
  plan.review = { status: 'pass' }
  plan.versions.rice = {
    safety: { status: 'pass' }, observedDays: 7, eatenCount: 3,
    tastings: [{ taste: 8, comfort: 8, acceptance: 7 }]
  }
  plan.evidence = {
    'days[0].meals[0].burden.costs[0].yuan': {
      kind: 'estimated', source: '午餐任务单', unit: '元', date: '2026-12-01', basis: '每份总价扣除能源费用'
    }
  }
  return plan
}
