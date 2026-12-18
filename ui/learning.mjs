import { state } from './store.mjs'
import { levels } from './catalog.mjs'
import { esc } from './view.mjs'

const dimensions = ['营养健康', '制作便利', '经济成本', '清洗便利', '口味与体验']
const [nutrition, cooking, cost, washing, taste] = dimensions
const lessons = {
  1: { expected: '营养健康', skills: [...dimensions, nutrition, cooking] },
  2: { expected: '先看餐次和完整性', skills: [nutrition] },
  3: { expected: '还得看其他分项', skills: [cost] },
  4: { expected: '同时满足三条限制的', skills: [cooking, cooking, cost] },
  5: { expected: '先查安全', skills: [nutrition] },
  6: { expected: '先看复核结论', skills: [nutrition, nutrition, taste, taste, taste, nutrition] },
  7: { expected: '先看已知风险', skills: [nutrition, taste, taste, taste] },
  8: { expected: '先按资格筛', skills: [nutrition] },
  9: { expected: '等待另算', skills: [cooking] },
  10: { expected: '切开重叠的时间', skills: [cooking] },
  11: { expected: '还有别的步骤', skills: [cooking] },
  12: { expected: '还要看单次时长', skills: [cooking] },
  13: { expected: '只记用掉的', skills: [cost] },
  14: { expected: '按实吃份数', skills: [cost] },
  15: { expected: '先看看餐价包含什么', skills: [cost] },
  16: { expected: '还得留出其他支出', skills: [cost] },
  17: { expected: '看实际洗几遍', skills: [washing] },
  18: { expected: '两处合并扣一次', skills: [washing] },
  19: { expected: '按负担种类扣', skills: [washing, cooking] },
  20: { expected: '还要核查安全', skills: [washing, washing, cooking] },
  21: { expected: '还要看饱腹和重复意愿', skills: [taste] },
  22: { expected: '另开试吃单', skills: [taste] },
  23: { expected: '要看每一款', skills: [taste] },
  24: { expected: '还得看观察天数', skills: [taste] },
  25: { expected: '各项分别封顶', skills: [nutrition] },
  26: { expected: '还要计入其他食材', skills: [nutrition] },
  27: { expected: '保留全部项目', skills: [nutrition] },
  28: { expected: '核算单餐搭配', skills: [nutrition, nutrition, taste] },
  29: { expected: '先留空待查', skills: [cooking, cost, nutrition, nutrition, nutrition], predictionSkill: nutrition },
  30: { expected: '保留未知的分值', skills: [taste] },
  31: { expected: '先看区间有没有重叠', skills: [cooking] },
  32: { expected: '补一次试吃', skills: [taste] }
}

export function recordLearning(level, prediction, checks) {
  const { expected } = lessons[level.number] ?? level
  const learning = state.learning ??= {}
  const entries = learning[level.number] ??= {}
  function record(key, { label, ok, value, why }) {
    const mistake = ok ? entries[key]?.mistake : { value: String(value ?? '未选'), why }
    entries[key] = { label, ok: !!ok, mistake }
  }
  if (expected) record('prediction', {
    label: '预测 · ' + level.question, value: prediction, ok: prediction === expected, why: level.actual
  })
  checks.forEach((check, i) => {
    if (i >= checks.length - 2 && (check.value == null || check.value === '未填')) return
    record(i, check)
  })
}

function point(index, percent) {
  const angle = index * 2 * Math.PI / 5
  return [180 + Math.sin(angle) * percent, 145 - Math.cos(angle) * percent]
}

function radar(stats) {
  const labels = [[180, 17], [321, 105], [260, 249], [100, 249], [43, 105]]
  const points = stats.map(({ percent }, i) => point(i, percent))
  const description = stats.map(({ name, result }) => name + ' ' + result).join('，')
  return `<svg viewBox="0 0 360 280" role="img" aria-label="五维能力雷达图，${description}">
    <g fill="none" stroke="#cea975" stroke-width="1.5">
      ${[100, 75, 50, 25].map(p => `<polygon fill="#fffcf2" points="${stats.map((_, i) => point(i, p)).join(' ')}"/>`).join('')}
      ${stats.map((_, i) => `<path d="M180 145 L${point(i, 100)}"/>`).join('')}
      <polygon points="${points.join(' ')}" fill="#71c3a3" fill-opacity=".58" stroke="#23735d" stroke-width="3"/>
    </g>
    ${stats.map(({ name, result, total }, i) => `
      ${total ? `<circle cx="${points[i][0]}" cy="${points[i][1]}" r="4.5" fill="#23735d" stroke="white"/>` : ''}
      <text text-anchor="middle" x="${labels[i][0]}" y="${labels[i][1]}" fill="#57331f" font-weight="bold">${name}
        <tspan x="${labels[i][0]}" dy="20" fill="#23735d">${result}</tspan>
      </text>`).join('')}
  </svg>`
}

function levelRecord(level) {
  const { skills = [nutrition], predictionSkill = skills[0] } = lessons[level.number] ?? level
  const items = Object.entries(state.learning?.[level.number] ?? {}).map(([key, item]) => ({
    ...item, skill: key === 'prediction' ? predictionSkill : skills[key] ?? skills[0]
  }))
  const pending = items.filter(item => !item.ok).length
  return { level, items, pending }
}

function notebook({ level, items, pending }) {
  const status = pending ? '待复练 ' + pending + ' 项' : '已练项目全部达成'
  const practice = state.practice?.[level.number]
  return `<details>
    <summary>第 ${level.number} 关 · ${level.title} · ${status}</summary>
    <p><button data-practice="${level.number}">${practice ? '继续' : ''}复练第 ${level.number} 关</button></p>
    <div class="checks">${items.sort((a, b) => a.ok - b.ok).map(({ label, skill, ok, mistake }) =>
      `<p class="${ok ? 'yes' : 'no'}">
        <b>${ok ? mistake ? '已改正' : '已达成' : '待复练'} · ${skill}</b>${label === skill ? '' : '<br>' + esc(label)}
        ${mistake ? `<br><span>上次错误 · ${esc(mistake.value)}</span>
          <br><span>提示 · ${esc(mistake.why)}</span>` : ''}
      </p>`).join('')}</div>
  </details>`
}

export function learning() {
  const groups = levels.map(levelRecord).filter(group => group.items.length)
  const records = groups.flatMap(group => group.items)
  const stats = dimensions.map(name => {
    const items = records.filter(item => item.skill === name)
    const total = items.length
    const correct = items.filter(item => item.ok).length
    const percent = total ? Math.round(100 * correct / total) : 0
    return { name, result: total ? percent + '%' : '未练', percent, total, correct }
  })
  return `<section class="grid">
    ${radar(stats)}
    <div><h2>知识熟练度</h2>
      ${records.length ? `<p>预测、答题和操作各看最近一次提交。已练的知识点中，答对或做对的比例就是熟练度。</p>
        ${stats.map(({ name, correct, total }) => `<p><b>${name} · 达成 ${correct} / ${total}</b></p>`).join('')}`
        : '<p>完成预测和操作，揭晓结果后就能看到五项练习表现。</p>'}
    </div>
  </section>
  <h2>学习记录与错题本</h2>
  ${groups.length ? groups.sort((a, b) => b.pending - a.pending).map(notebook).join('') : '<p>还没有练习记录。</p>'}`
}
