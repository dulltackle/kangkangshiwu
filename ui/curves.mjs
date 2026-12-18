import { scoreNutrition } from '../engine/nutrition.mjs'
import { esc } from './view.mjs'

export const nutrientCurves = [
  { key: 'fiber', name: '补足', label: '膳食纤维', unit: 'g', max: 50, step: 1, points: [0, 25, 50], limit: 3,
    formula: '3 × min（1，克数 ÷ 25）' },
  { key: 'sodium', name: '限制', label: '总钠', unit: 'mg', max: 5000, step: 100, points: [0, 2000, 4000, 5000], limit: 1,
    formula: 'max（0，min（1，2 − 毫克数 ÷ 2000））' },
  { key: 'fat', name: '范围', label: '脂肪供能比', unit: '%', max: 60, step: 1, points: [0, 20, 30, 60], limit: 1,
    formula: '取 20% 补足与 30% 限制两者的较小值' }
]

export function nutrientScore(key, value) {
  const nutrition = key === 'fat' ? { energy: 1950, fat: value * 1950 / 900 } : { [key]: value }
  const [day] = scoreNutrition({ scope: 'meal', share: 1, targetKcal: 1950, days: [{ meals: [{ nutrition }] }] }).daily
  return (day.parts[key] ?? day.components[key])[0]
}

export function curveChart({ label, unit, max, points, ticks = points, limit }, value, score) {
  const x = n => 22 + n / max * 224
  const y = n => 88 - score(n) / limit * 74
  return `<svg role="img" aria-label="${esc(label)} ${+Number(value).toFixed(4)} ${esc(unit)}，得 ${score(value).toFixed(2)} 分" viewBox="0 0 272 114">
    <path d="M22 14H246M22 88H246" stroke="#ddb78c" stroke-dasharray="4"/>
    <polyline points="${points.map(n => [x(n), y(n)].join(',')).join(' ')}" fill="none" stroke="#23735d" stroke-width="4" stroke-linejoin="round"/>
    <path d="M${x(value)} 88V${y(value)}" stroke="#ac4529" stroke-width="2" stroke-dasharray="4"/>
    <circle cx="${x(value)}" cy="${y(value)}" r="6" fill="#df5c2d" stroke="white" stroke-width="2"/>
    <g fill="currentColor" font-size="12" text-anchor="middle"><text x="9" y="17">${Number(limit)}</text>
      ${ticks.map(n => `<text x="${x(n)}" y="106">${Number(n)}</text>`).join('')}</g>
  </svg>`
}
