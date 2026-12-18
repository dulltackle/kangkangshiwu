import { esc } from './view.mjs'
import { scoreCard } from './score.mjs'
import { goals } from './personal.mjs'

const titles = { total: '综合', nutrition: '营养', active: '最短主动', cleaning: '最易清洗', cost: '最低成本', taste: '最好吃', batch: '批量制作' }
const fmt = n => n == null ? '未知' : +n.toFixed(2)
const names = ids => ids.length ? ids.join('、') : '暂无'
const change = values => values.map(v => v ?? '无').join(' → ')

function delta(d) {
  if (!d) return ''
  const difference = [...new Set(d.total)].map(n => n && Math.abs(n) < .005 ? n.toPrecision(3) : n.toFixed(2))
  return `<p>分差 ${difference.join('～')}，等级 ${change(d.grade)}，名次 ${change(d.rank)}。<br>
    成本变化 ${fmt(d.costYuan)} 元，主动 ${fmt(d.activeMin)} 分钟，折算 ${fmt(d.weightedMin)} 分钟，
    最长操作 ${fmt(d.longestMin)} 分钟，清洗 ${fmt(d.washCount)} 件。</p>
    <details><summary>营养缺口变化</summary>${d.gaps.map((g, i) =>
      `<p>${i ? '后' : '前'} · ${esc(g.join('、') || '暂无')}</p>`).join('')}</details>`
}

export function comparison({ results, groups, pairs, deltas }, weeks) {
  return `<div class="grid">${results.map((r, i) => {
    const m = r.metrics
    const a = weeks[+r.id.slice(1) - 1]
    return `<div>${scoreCard(r, r.id + ' · ' + a.name)}
      <b>${goals[r.goal]} · ${r.targetKcal} kcal／日 · ${r.rank ? '第 ' + r.rank + ' 名' : '不入榜'}</b>
      <p>日均 ${fmt(m.costYuan)} 元，主动 ${fmt(m.activeMin)} 分钟，折算 ${fmt(m.weightedMin)} 分钟，
        最长备餐 ${fmt(m.longestMin)} 分钟，每顿洗 ${fmt(m.washCount)} 件。</p>
      <p>批量制作 · ${!r.batch ? '无批次' : esc(r.batch.reason ??
        `每份主动 ${fmt(r.batch.activePerPortion)} 分钟，复热口味 ${fmt(r.batch.reheatTaste)}`)}</p>
      ${deltas[i] ? '<b>相对各自基准</b>' + delta(deltas[i]) : ''}</div>`
  }).join('')}</div>
  ${pairs.map(p => `<article class="receipt"><h3>${p.ids[1]} 减 ${p.ids[0]}</h3>
    <b>${esc(p.reason ?? p.winner + ' 领先')}</b>${delta(p.delta)}</article>`).join('')}
  <h2>分类优胜者</h2>
  <p>只比较同目标、同证据水平的整周方案。Pareto 前沿保留没有其他方案五项都不差且至少一项更好的候选。</p>
  ${groups.map(g => `<article class="receipt"><h3>同组 · ${names(g.ids)}</h3>
    ${Object.entries(titles).map(([key, title]) => `<p>${title} · ${g.winners[key].length > 1 ? '并列 ' : ''}${names(g.winners[key])}</p>`).join('')}
    <b>Pareto 前沿 · ${names(g.frontier)}</b></article>`).join('')}`
}
