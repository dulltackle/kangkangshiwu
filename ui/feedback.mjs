import { state, save } from './store.mjs'

const preferences = document.getElementById('preferences')
export const settings = () => state.settings ?? { music: true, effects: true, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }

export function syncSettings() {
  const options = settings()
  if (audio) {
    music.gain.value = +options.music
    effects.gain.value = +options.effects
  }
  document.documentElement.classList.toggle('reduced', options.reduced)
  for (const input of preferences.querySelectorAll('input')) input.checked = options[input.name]
}

preferences.onchange = ({ target }) => {
  state.settings = { ...settings(), [target.name]: target.checked }
  save()
  syncSettings()
  if (target.name === 'effects') chime(72, 76)
}

document.addEventListener('click', event => {
  if (event.target.closest('.settings')) preferences.showModal()
})

let audio, music, effects

function note(output, midi, start, length, volume, type = 'sine') {
  const tone = audio.createOscillator()
  const envelope = audio.createGain()
  tone.type = type
  tone.frequency.value = 440 * 2 ** ((midi - 69) / 12)
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(volume, start + 0.015)
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + length)
  tone.connect(envelope).connect(output)
  tone.start(start)
  tone.stop(start + length)
}

function musicLoop() {
  const tune = [
    [48, 55, 64, 67, 72, 0, 74, 76], [45, 52, 60, 72, 0, 69, 67, 0],
    [41, 48, 57, 65, 69, 72, 74, 0], [43, 50, 59, 71, 0, 67, 0, 62],
    [40, 47, 55, 64, 67, 71, 74, 0], [45, 52, 60, 76, 0, 72, 69, 0],
    [38, 45, 53, 65, 69, 0, 72, 69], [43, 50, 59, 67, 0, 62, 0, 0]
  ]
  let bar = 0
  let start = audio.currentTime
  function schedule() {
    if (start < audio.currentTime) start = audio.currentTime
    const [bass, fifth, third, ...melody] = tune[bar++ % tune.length]
    note(music, bass, start, 1.3, 0.075)
    for (const beat of [0.64, 1.28]) {
      note(music, fifth, start + beat, 0.94, 0.035)
      note(music, third, start + beat + 0.045, 0.8, 0.03)
    }
    melody.forEach((pitch, i) => {
      if (pitch) note(music, pitch, start + [0, 0.39, 0.64, 1.28, 1.67][i], 1, 0.05, 'triangle')
    })
    start += 1.92
    setTimeout(schedule, (start - audio.currentTime - 0.3) * 1000)
  }
  schedule()
}

function listen() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    music = audio.createGain()
    effects = audio.createGain()
    music.connect(audio.destination)
    effects.connect(audio.destination)
    syncSettings()
    musicLoop()
  }
  if (audio.state === 'suspended') audio.resume()
}

export function chime(...notes) {
  if (!effects || !settings().effects) return
  notes.forEach((pitch, i) => note(effects, pitch, audio.currentTime + i * 0.13, notes.length === 1 ? 0.16 : 0.44, 0.13))
}

document.addEventListener('click', event => {
  listen()
  if (event.target.closest('summary')) chime(74)
  else if (event.target.closest('button:not(#submit,.rice-plate)')) chime(69)
}, true)

export function serve(icon) {
  chime(76, 84)
  if (!settings().reduced) icon.classList.add('served')
}

export function cooking(kind) {
  const effect = {
    steam: ['蒸汽', '<path d="M7 26C16 17 0 15 8 6M17 25C25 16 9 13 17 3M25 26C33 18 18 14 26 8" fill="none" stroke="#36827c" stroke-width="3"/>'],
    bubble: ['气泡', '<g fill="#94e3fb" stroke="#276f91" stroke-width="2"><circle cx="9" cy="20" r="6"/><circle cx="22" cy="9" r="5"/><circle cx="23" cy="24" r="3"/></g>'],
    flame: ['火焰', '<path fill="#ff7945" stroke="#9d3719" stroke-width="2" d="M17 30Q1 30 6 12L11 17Q18 11 14 2Q30 11 27 21Q25 29 17 30Z"/><path fill="#ffdf63" d="M15 28Q9 26 18 15Q26 27 15 28Z"/>']
  }[kind]
  return `<svg class="cooking ${kind}" role="img" aria-label="${effect[0]}" viewBox="0 0 32 32" stroke-linecap="round">${effect[1]}</svg>`
}
