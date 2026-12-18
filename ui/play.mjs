import { state, save } from './store.mjs'
import { chime } from './feedback.mjs'
import { cat, esc, meal } from './view.mjs'
import { levels } from './catalog.mjs'
import { scoreCard } from './score.mjs'
import { rewardFeedback } from './cabinet.mjs'
import { recordLearning } from './learning.mjs'
import { eventEntry } from './events.mjs'

function choices(label, options, value, field) {
  return `<fieldset><legend>${label}</legend><div class="choices">${options.map(option => {
    const { text, detail, meal: image } = typeof option === 'string' ? { text: option } : option
    return `<button data-field="${field}" data-pick="${esc(text)}" aria-label="${esc(text)}" aria-pressed="${text === value}">
      ${image != null ? meal(image) : ''}${esc(text)}${detail ? `<small>${esc(detail)}</small>` : ''}
    </button>`
  }).join('')}</div></fieldset>`
}

function evaluate(level, a) {
  const checks = level.checks?.(a) ?? level.fields.map(({ label, answer, why }, i) => ({
    label, value: a[i], ok: typeof answer === 'function' ? answer(a[i], a) : answer === a[i],
    why: typeof why === 'function' ? why(a[i], a) : why
  }))
  const pass = checks.slice(0, -2).every(item => item.ok)
  return { checks, stars: pass ? 1 + checks.slice(-2).filter(item => item.ok).length : 0 }
}

function review(level, a, next, practice, rewards) {
  const { stars, checks } = evaluate(level, a)
  return `<div class="dialog">${cat(stars ? 5 : 3)}<p>
      <b>${stars ? '过关啦！' : '再想一想'}这次获得 ${stars} 星 <span class="lit-stars">${'<i>★</i>'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></b>
      你的预测 · ${esc(a.prediction)}<br>实际 · ${esc(level.actual)}
    </p></div>
    ${level.number === 40 ? (stars
      ? '<p><b>主线通关 · 40 关全部完成！</b> 可以从任务板重玩任意关卡，或进入持续随机挑战。</p>'
      : '<p>本次评审未通过，请检查下方标有「待改」的决定。</p>') : ''}
    ${rewards}
    <div class="checks">${checks.map(({ label, value, ok, why }) =>
      `<p class="${ok ? 'yes' : 'no'}"><b>${ok ? '✓ 达成' : '待改'} · ${esc(label)}　${esc(value ?? '未选')}</b><br>${esc(why)}</p>`
    ).join('')}</div>
    <p class="study-links"><button data-go="rules">回查图鉴</button> <button data-go="lab">实验室复算</button></p>
    ${level.review?.(a) ?? ''}
    ${(level.results?.(a) ?? []).map(({ title, result }) => scoreCard(result, title)).join('')}
    <div class="actions">
      <button id="retry">改一处</button><button id="reset">重玩本关</button>
      ${practice ? '<button data-go="mine">返回错题本</button>' : ''}
      ${stars && next ? '<button class="primary" id="next">下一关</button>' : ''}
    </div>`
}

export function play(root, level, start, practice = false) {
  const { number, title, goal, bonuses, question, prediction, fields = [] } = level
  const next = !practice && levels[levels.indexOf(level) + 1]
  const games = practice ? (state.practice ??= {}) : state.games
  const game = games[number] ??= { step: 'predict', answers: level.initial?.() ?? {}, history: [] }
  save()

  function change(patch, redraw = true) {
    if (game.step === 'work') {
      game.history.push(game.answers)
      const undo = root.querySelector('#undo')
      if (undo) undo.disabled = false
    }
    game.answers = { ...game.answers, ...patch }
    save()
    if (redraw) draw()
  }

  function draw(rewards = '') {
    const a = game.answers
    const predict = game.step === 'predict'
    root.innerHTML = `<section class="sheet">
      <header>
        <small>${practice ? '错题复练 · ' : ''}第 ${level.chapter.number} 章 · ${level.chapter.title} ／ 第 ${number} 关</small>
        <h1>${title}</h1>
        ${!practice && number >= 25 ? eventEntry() : ''}
        <div class="goals">${[goal, ...bonuses].map(text => `<span>${text}</span>`).join('')}</div>
      </header>
      ${predict ? `
        ${game.skip ? '' : `<div class="dialog">${cat(1)}<p><b>星星</b>${question}</p><button id="skip">跳过引导</button></div>`}
        ${choices(game.skip ? '先预测 · ' + question : '先预测，再动手', prediction, a.prediction, 'prediction')}
        <div class="actions"><button class="primary" id="begin" ${a.prediction ? '' : 'disabled'}>开始操作</button></div>`
        : game.step === 'review' ? review(level, a, next, practice, rewards)
        : `${level.intro ?? ''}${level.work?.(a) ?? ''}
          ${fields.map((field, i) =>
            (i === fields.length - 2 ? '<h2>加星挑战 · 选做</h2>' : '') +
            (field.before ?? '') + choices(field.label, field.options, a[i], i)
          ).join('')}
          <div class="actions">
            <div role="alert"></div>
            <button id="undo" ${game.history.length ? '' : 'disabled'}>撤销</button>
            <button id="reset">重玩本关</button>
            <button id="submit" class="primary">揭晓结果</button>
          </div>`}
    </section>`
    const bind = (id, fn) => {
      const button = root.querySelector('#' + id)
      if (button) button.onclick = fn
    }
    function step(name, rewards) {
      game.step = name
      save()
      draw(rewards)
      window.scrollTo(0, 0)
    }
    bind('skip', () => { game.skip = true; step('predict') })
    bind('begin', () => step('work'))
    bind('retry', () => step('work'))
    bind('reset', () => start(number, true))
    bind('next', () => start(next.number))
    bind('undo', () => { game.answers = game.history.pop(); save(); draw() })
    bind('submit', () => {
      const problem = level.validate?.(game.answers)
      if (problem) {
        root.querySelector('.actions [role=alert]').textContent = problem
        return
      }
      const { stars, checks } = evaluate(level, game.answers)
      if (!practice && state.practice?.[number]?.step === 'review') delete state.practice[number]
      recordLearning(level, game.answers.prediction, checks)
      const before = { ...state.stars }
      if (stars) state.stars[number] = Math.max(stars, state.stars[number] || 0)
      step('review', rewardFeedback(before))
      if (stars) chime(72, 76, 79, 84)
      else {
        chime(67, 62)
        const puzzled = root.querySelector('.dialog .cat')
        setTimeout(() => {
          if (!puzzled.isConnected) return
          puzzled.outerHTML = cat(4)
          chime(64, 67)
        }, 1450)
      }
    })
    for (const button of root.querySelectorAll('[data-field]')) {
      button.onclick = () => {
        const { field, pick } = button.dataset
        const patch = {}
        if (fields[field]?.unique) fields.forEach(({ unique }, i) => {
          if (unique === fields[field].unique && a[i] === pick) patch[i] = undefined
        })
        change({ ...patch, [field]: pick })
      }
    }
    if (game.step === 'work') level.bind?.(root, a, change)
  }
  draw()
}
