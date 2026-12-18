import { state, save } from './store.mjs'

const chapters = ['午餐小当家', '安全守门员', '时间魔法师', '精算掌柜', '洗碗能手',
  '试吃达人', '营养研究员', '证据侦探', '一周规划师', '食屋大厨']
const decorations = ['橙色郁金香', '布偶猫', '草莓蛋糕', '黄铜烛灯', '泰迪熊', '罗勒盆栽',
  '星星夜灯', '天鹅八音盒', '蓝花茶壶', '红顶小屋', '木轮小鸭', '白兔水晶球']
const challenges = [
  [1, '第一颗笑星'], [3, '戴上厨师帽'], [6, '翻开食谱'], [10, '左右开弓'],
  [14, '小锅开火'], [18, '满载而归'], [22, '分秒必争'], [26, '星星的搭档'], [40, '满星桂冠']
]

export function badges(stars) {
  const perfect = Object.values(stars).filter(n => n === 3).length
  return [
    { id: 10, decor: 0, name: '初来食屋', goal: '通过第 1 关', earned: !!stars[1] },
    ...challenges.map(([n, name], i) => ({
      id: i + 11, decor: i === 0 ? 1 : null, name, goal: `${n} 关获得三星`, earned: perfect >= n
    })),
    ...chapters.map((name, i) => ({
      id: i, decor: i + 2, name, goal: `通过第 ${i + 1} 章`,
      earned: [1, 2, 3, 4].every(n => stars[i * 4 + n])
    }))
  ]
}

function medal(id) {
  const x = [0.79858, 25.28838, 49.8669, 74.3567, 99.02396][id % 5]
  const y = [1.88902, 34.47462, 66.82409, 99.17355][Math.floor(id / 5)]
  return `<span class="medal" style="background-position:${x}% ${y}%"></span>`
}

export function rewardFeedback(before) {
  const old = badges(before)
  return badges(state.stars).filter((item, i) => item.earned && !old[i].earned).map(item =>
    `<button class="reward" data-go="cabinet">${medal(item.id)}
      <span>获得徽章 · ${item.name}
        ${item.decor != null ? `<small>解锁摆件 · ${decorations[item.decor]}</small>` : ''}
        <small>去展示柜看看 ›</small>
      </span>
    </button>`
  ).join('')
}

function ornament(id) {
  return `<span class="ornament" role="img" aria-label="${decorations[id]}"
    style="background-position:${id % 4 * 100 / 3}% ${Math.floor(id / 4) * 50}%"></span>`
}

export function kitchenDecor() {
  const id = state.decoration
  return id != null && badges(state.stars).some(item => item.earned && item.decor === id)
    ? `<div class="table-decor">${ornament(id)}</div>` : ''
}

function decorCard({ decor, goal, earned }) {
  const name = decorations[decor]
  return `${ornament(decor)}<strong>${name}</strong><small>${goal}</small>
    <button data-preview="${decor}" aria-label="预览${name}" ${earned ? '' : 'disabled'}>
      ${!earned ? '未解锁' : decor === state.decoration ? '已布置' : '预览'}
    </button>`
}

export function cabinet(root, decor) {
  const items = badges(state.stars).filter(item => !decor || item.decor != null)
  root.innerHTML = `<section class="sheet">
    <h1>展示柜</h1>
    <div class="choices">
      <button data-go="cabinet" aria-pressed="${!decor}">成就徽章</button>
      <button data-go="decor" aria-pressed="${decor}">厨房摆件</button>
    </div>
    <h2>${decor ? '摆件' : '徽章'} ${items.filter(item => item.earned).length} / ${items.length}</h2>
    <div class="shelves">${items.sort((a, b) => b.earned - a.earned).map(item =>
      `<div class="collectible ${item.earned ? 'earned' : ''}" role="group"
        aria-label="${decor ? decorations[item.decor] : item.name}">
        ${decor ? decorCard(item) : `${medal(item.id)}<strong>${item.name}</strong>
          <small>${item.goal}</small><b>${item.earned ? '已获得' : '未获得'}</b>`}
      </div>`
    ).join('')}</div>
    <dialog class="decor-preview" aria-labelledby="preview-title"></dialog>
  </section>`
  const dialog = root.querySelector('dialog')
  for (const button of root.querySelectorAll('[data-preview]:enabled')) {
    button.onclick = () => {
      const id = Number(button.dataset.preview)
      dialog.innerHTML = `<h2 id="preview-title">预览 · ${decorations[id]}</h2>
        <div>${ornament(id)}</div>
        <button class="cancel">返回</button>
        <button class="primary" data-go="home">${state.decoration === id ? '收起摆件' : '摆到厨房'}</button>`
      dialog.querySelector('.cancel').onclick = () => dialog.close()
      dialog.querySelector('.primary').onclick = () => {
        if (state.decoration === id) delete state.decoration
        else state.decoration = id
        save()
      }
      dialog.showModal()
    }
  }
}
