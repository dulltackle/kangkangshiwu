import { state, save } from './store.mjs'
import { syncSettings } from './feedback.mjs'
import { manageBackup } from './backup.mjs'
import { cat, icon } from './view.mjs'
import { chapters, levels } from './catalog.mjs'
import { sandbox } from './sandbox.mjs'
import { planner } from './planner.mjs'
import { table } from './table.mjs'
import { play } from './play.mjs'
import { cabinet, kitchenDecor } from './cabinet.mjs'
import { learning } from './learning.mjs'
import { eventEntry, eventRound, finished } from './events.mjs'
import { laboratory } from './laboratory.mjs'
import { atlas } from './atlas.mjs'

const root = document.querySelector('main')
const nav = document.querySelector('nav')
const tabs = { home: '厨房', map: '关卡', lab: '实验室', mine: '我的' }
const stars = () => Object.values(state.stars).reduce((a, b) => a + b, 0)

let nap
function wake() {
  const guide = root.querySelector('.guide')
  if (!guide) return
  if (guide.classList.contains('sleeping')) {
    guide.classList.remove('sleeping')
    guide.querySelector('.cat').outerHTML = cat()
  }
  clearTimeout(nap)
  nap = setTimeout(() => {
    guide.classList.add('sleeping')
    guide.querySelector('.cat').outerHTML = cat(6)
  }, 9000)
}
document.addEventListener('pointermove', wake)
document.addEventListener('pointerdown', wake)
document.addEventListener('keydown', wake)

function kitchen(current) {
  const game = state.games[current.number]
  const step = { predict: '预测', work: '操作', review: '复盘' }[game?.step]
  root.innerHTML = `<section class="kitchen">
    <div class="brand"><h1>康康<span>食屋</span></h1><b>用更少的精力，吃好每一顿</b></div>
    <button class="count" data-go="mine" aria-label="查看星级">${icon('star')} ${stars()}</button>
    <button class="settings" aria-label="视听设置">${icon('settings')}</button>
    <div class="guide">${kitchenDecor()}${cat()}<p><b>星星</b>${finished() ? '主线通关！' : game ? '一起接着做吧！' : '今天，吃点什么呢？'}</p></div>
    <div class="board">
      <button data-go="map">任务板 <span aria-hidden="true">❯</span></button>
      <strong>第 ${current.chapter.number} 章 · ${current.chapter.title}</strong>
      <span>第 ${current.number} 关${step ? ' · ' + step : ' · ' + current.title}</span>
      <button class="primary" data-start="${current.number}">${game ? '继续冒险' : '开始第一关'} <span aria-hidden="true">▶</span></button>
    </div>
    <div class="stations">
      <button class="fridge-door" data-go="foods">冰箱</button>
      <button class="stove-door" data-go="sandbox" aria-label="灶台 · 自由搭配">灶台</button>
      <button class="book-door" data-go="rules">书本</button>
      <button class="lab-door" data-go="lab">实验台</button>
      <button class="cabinet-door" data-go="cabinet">展示柜</button>
      <button class="table-door" data-go="table">餐桌</button>
    </div>
  </section>`
  wake()
}

function overview(page) {
  root.innerHTML = `<section class="sheet">
    <h1>${page === 'mine' ? '我的星级' : '任务板'} <span class="badge">${icon('star')} ${stars()} / ${levels.length * 3}</span></h1>
    ${page === 'mine' ? '<button class="settings">视听设置</button> <button id="backup">存档管理</button>' + learning() : ''}
    ${page === 'map' ? eventEntry() : ''}
    ${chapters.map(chapter => `<h2>第 ${chapter.number} 章 · ${chapter.title}</h2>
      <div class="grid">${levels.filter(l => l.chapter === chapter).map(level => {
        const n = level.number
        const previous = levels[levels.indexOf(level) - 1]
        const locked = previous && !state.stars[previous.number]
        return `<button class="tile" data-start="${n}" ${locked ? 'disabled' : ''}>
          第 ${n} 关 · ${level.title}
          <small>${locked ? '先通过第 ' + previous.number + ' 关' :
            state.stars[n] ? '最高 ' + state.stars[n] + ' 星 · 重玩' : state.games[n] ? '继续冒险' : '开始挑战'}</small>
        </button>`
      }).join('')}</div>`).join('')}
  </section>`
  if (page === 'mine') root.querySelector('#backup').onclick = () => manageBackup(() => go('home'))
}

function study(page) {
  const fromKitchen = root.querySelector('.kitchen')
  const fromLab = root.querySelector('.laboratory')
  const previous = [...root.childNodes]
  const previousNav = nav.innerHTML
  const y = window.scrollY
  const destination = fromKitchen ? '厨房' : fromLab ? '实验室' : '原页'
  root.innerHTML = `<section class="sheet study">
    <button class="study-back">返回${destination}</button><div class="study-content"></div>
  </section>`
  const back = root.querySelector('.study-back')
  back.onclick = () => {
    if (fromKitchen) return go('home')
    root.replaceChildren(...previous)
    nav.innerHTML = previousNav
    window.scrollTo(0, y)
  }
  const content = root.querySelector('.study-content')
  if (page === 'lab') laboratory(content)
  else atlas(content, page)
  for (const button of nav.querySelectorAll('button')) {
    button.setAttribute('aria-current', button.dataset.go === 'lab' && page === 'lab')
    if (fromLab && button.dataset.go === 'lab') button.onclick = back.onclick
  }
  window.scrollTo(0, 0)
}

function go(page, exercise) {
  clearTimeout(nap)
  if (page === 'lab' && root.querySelector('.laboratory')) return
  if (['lab', 'rules', 'foods'].includes(page)) return study(page)
  const current = levels.find(level => level.number === state.current)
  nav.innerHTML = Object.entries(tabs).map(([key, name]) =>
    `<button data-go="${key}" aria-current="${key === (page === 'play' ? 'map' : page)}">${icon(key)}${name}</button>`
  ).join('')
  if (page === 'home') kitchen(current)
  else if (page === 'cabinet' || page === 'decor') cabinet(root, page === 'decor')
  else if (page === 'play') play(root, current, start)
  else if (page === 'events') eventRound(root)
  else if (page === 'sandbox') sandbox(root)
  else if (page === 'planner') planner(root)
  else if (page === 'table') table(root)
  else if (exercise) play(root, exercise, practice, true)
  else overview(page)
  window.scrollTo(0, 0)
}

function practice(n, reset = false) {
  const level = levels.find(item => item.number === n)
  const previous = levels[levels.indexOf(level) - 1]
  if (!level || !state.learning?.[n] || (previous && !state.stars[previous.number])) return
  if (reset) delete state.practice[n]
  go('mine', level)
}

function start(n, reset = false) {
  state.current = n
  if (reset) delete state.games[n]
  save()
  go('play')
}

document.addEventListener('click', e => {
  const button = e.target.closest('button')
  if (!button) return
  const { go: page, start: number } = button.dataset
  if (page) go(page)
  if (button.dataset.practice) practice(+button.dataset.practice)
  if (number) start(+number, !button.classList.contains('primary') && !!state.stars[number])
})

function setupScrollbar() {
  const rail = document.getElementById('scrollbar')
  const track = rail.querySelector('div')
  const thumb = track.querySelector('i')
  let limit, travel

  function position() {
    if (rail.hidden) return
    const y = Math.max(0, Math.min(scrollY, limit))
    thumb.style.transform = `translateY(${travel * y / limit}px)`
    rail.classList.toggle('at-start', y < 1)
    rail.classList.toggle('at-end', limit - y < 1)
  }

  function measure() {
    const height = document.documentElement.scrollHeight
    limit = height - document.documentElement.clientHeight
    rail.hidden = limit <= 0
    if (rail.hidden) return
    thumb.style.height = (1 - limit / height) * 100 + '%'
    travel = track.clientHeight - thumb.getBoundingClientRect().height
    position()
  }

  rail.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return
    const { top, bottom } = thumb.getBoundingClientRect()
    if (event.clientY < top || event.clientY > bottom) {
      window.scrollBy(0, (event.clientY < top ? -1 : 1) * innerHeight * .7)
      return
    }
    const start = scrollY
    rail.setPointerCapture(event.pointerId)
    rail.onpointermove = move => {
      if (move.pointerId === event.pointerId && travel > 0) {
        window.scrollTo(0, start + (move.clientY - event.clientY) * limit / travel)
      }
    }
  }
  rail.onlostpointercapture = () => { rail.onpointermove = null }
  new ResizeObserver(measure).observe(root)
  window.addEventListener('resize', measure)
  window.addEventListener('scroll', position)
}

setupScrollbar()
syncSettings()
go('home')
