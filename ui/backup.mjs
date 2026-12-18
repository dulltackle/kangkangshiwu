import { state } from './store.mjs'
import { settings } from './feedback.mjs'

function download() {
  const { meals = [], mealDraft, weeks = [], weekDraft, settings: preferences = settings(), ...game } = state
  const data = { version: 1, settings: preferences, game, personal: { meals, mealDraft, weeks, weekDraft } }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  link.download = 'kangkangshiwu-' + new Date().toISOString().slice(0, 10) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export function manageBackup() {
  document.getElementById('download').onclick = download
  document.getElementById('archive').showModal()
}
