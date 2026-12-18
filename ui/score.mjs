import { esc } from './view.mjs'
import { references } from '../engine/nutrition-reference.mjs'

const dimensions = [
  ['营养健康', 35, '#499977'], ['制作便利', 25, '#4c91b7'], ['经济成本', 20, '#e4a331'],
  ['清洗便利', 12, '#9473b1'], ['口味与体验', 8, '#d76f50']
]
const names = {
  energy: '能量', protein: '蛋白质', macros: '脂肪与碳水', fiber: '膳食纤维', vitamins: '维生素',
  minerals: '矿物质', structure: '食物结构', limits: '限制项', time: '时间', operation: '操作',
  procurement: '采购储存', decision: '决策容错', quantity: '件数', difficulty: '难度', areas: '环境',
  grains: '谷类', vegetables: '蔬菜', wholeGrains: '全谷杂豆', tubers: '薯类', fruit: '鲜果', milk: '奶类',
  qualityProtein: '优质蛋白', sourceProtein: '指定来源蛋白', fat: '脂肪', carbs: '碳水', linoleic: '亚油酸',
  saturatedFat: '饱和脂肪', ala: 'α-亚麻酸', transFat: '反式脂肪', oil: '用油', addedSugar: '添加糖', count: '种数'
}
const fmt = n => n == null ? '未知' : +n.toFixed(4)
const list = rows => rows.map(text => esc(text).replace(/\d+\.\d{5,}/g, n => fmt(+n))).join('、').replaceAll('。、', '。')

function trace(result) {
  const nutrition = result.trace.find(row => row.units)
  const m = result.metrics
  const intake = result.contribution ?? result.average ?? {}
  const raw = Object.entries(intake).filter(([key, n]) =>
    n != null && (names[key] || references[key])).map(([key, n]) =>
    `${names[key] || references[key].name} ${fmt(n)} ${nutrition.units[key] ?? ''}`)
  const kinds = {
    ingredient: '食材', energy: '能源', supply: '耗材', transport: '交通', delivery: '配送',
    equipment: '设备', loss: '损耗', takeout: '外购', supplement: '补充剂', other: '其他费用'
  }
  const costs = result.trace.filter(row => row.line).map(row => `${kinds[row.line.kind]} ${fmt(row.yuan)} 元`)
  const dates = new Set(Object.values(result.evidence ?? {}).map(item => item.date)
    .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)))
  const parts = Object.entries({ ...result.parts?.nutrition, ...result.parts?.burden }).map(([key, pair]) =>
    `${names[key]} ${[...new Set(pair)].map(n => n.toFixed(2)).join('～')}`)
  const nodes = values => values.map(([x,y]) => x + ' → ' + y).join('，')
  return `<details><summary>原始数据与公式条款</summary>
    <p>${result.share ? '一人实吃 ' + result.portions + ' 份，计划份额 ' + (result.share === 1/3 ? '1/3' : result.share) : '连续 7 天'}，
      全天目标 T ＝ ${fmt(nutrition.targetKcal)} kcal，计分比例 r ＝ ${fmt(nutrition.share)}。</p>
    <p>${list(raw)}</p>
    ${dates.size ? `<p>记录日期 · ${list([...dates])}</p>` : ''}
    ${costs.length ? `<p>原始费用 · ${list(costs)}</p>` : ''}
    ${m ? `<p>主动 ${fmt(m.activeMin)} 分钟，折算 ${fmt(m.weightedMin)} 分钟，最长操作 ${fmt(m.longestMin)} 分钟。
      成本 ${fmt(m.costYuan)} 元，清洗 ${fmt(m.washCount)} 件，洗碗 ${fmt(m.washMin)} 分钟。</p>` : ''}
    ${Object.values(result.versions ?? {}).map(v =>
      `<p>观察 ${fmt(v.observedDays)} 天，实吃 ${fmt(v.eatenCount)} 次。口味 ${fmt(v.taste)}，最低 ${fmt(v.minimumTaste)}，饱腹舒适 ${fmt(v.comfort)}，长期接受 ${fmt(v.acceptance)}。</p>`
    ).join('')}
    <p>${list(parts)}</p>
    ${result.parts ? `<p>营养满分 · 能量 5、蛋白质 5、脂肪与碳水 4、膳食纤维 3、维生素 5、矿物质 5、食物结构 4、限制项 4。
      便利满分 · 时间 15、操作 4、采购储存 3、决策容错 3。清洗满分 · 件数 5、难度 4、环境 3。</p>` : ''}
    ${result.trace.filter(row => row.formula).map(row =>
      `<p><b>${row.section.startsWith('第') ? row.section : '第 ' + row.section + ' 节'}</b>　
        ${typeof row.formula === 'string' ? esc(row.formula) :
          Object.entries(row.formula).map(([k,f]) => (names[k] ?? '') + ' ' + esc(f)).join('<br>')}
        ${row.minutes != null ? `。等效日均 ${fmt(row.minutes)} 分钟，${fmt(row.yuan)} 元` : ''}
        ${row.timeNodes ? `<br>分钟 → 分数　${nodes(row.timeNodes)}<br>元 → 分数　${nodes(row.costNodes)}` : ''}
      </p>`
    ).join('')}
  </details>`
}

export function scoreCard(result, title) {
  if (!result.ok) return `<p role="alert">${list(result.errors.map(e => e.reason))}</p>`
  const status = { pass: '门槛通过', reject: '淘汰', pending: '待验证' }[result.status]
  const gaps = result.largestGaps?.map(gap => gap.label + '差 ' + fmt(gap.points) + ' 分')
  return `<article class="score">
    <h2>${esc(title)}</h2>
    <b>${status} · ${result.grade ? result.grade + ' 级' : '无正式等级'}${result.needsImprovement ? ' · 需改良' : ''}
    ${result.rankable ? '' : ' · 不入排名'} · ${result.evidenceLevel === 'measured' ? '实测' : '预估'}</b>
    ${result.contributionOnly ? '<p>仅列贡献与缺口，先补齐整餐。</p>' :
      `<h3>总分 <span class="rolling">${result.displayTotal}</span></h3>${Object.keys(result.scores).map((key, index) => {
        const [name, max, color] = dimensions[index]
        const [low, high] = result.scores[key]
        return `<div class="bar"><b>${name}</b>
          <i style="--color:${color};--low:${100*low/max}%;--high:${100*high/max}%"></i>
          <span>${result.displayScores[key]} / ${max}</span></div>`
      }).join('')}`}
    <details><summary>原因与改良</summary>
      ${gaps?.length ? `<p>最大缺口 · ${list(gaps)}</p>` : ''}
      <p>${list([...result.reasons, ...result.warnings ?? []])}</p>
      ${result.share && result.daily?.[0]?.anomalies.length
        ? `<p class="no">本餐核查 · ${list(result.daily[0].anomalies)}</p>` : ''}
      ${result.gaps.length ? `<p>${result.share ? '其余餐' : '全周'} · ${list(result.gaps)}</p>` : ''}
      <p>${list(result.suggestions ?? [])}</p>
      ${result.adoption ? `<p>${esc(result.adoption)}</p>` : ''}
      ${result.pending.length ? `<p>待核实 · ${list(result.pending)}</p>` : ''}
      ${trace(result)}
    </details>
  </article>`
}
