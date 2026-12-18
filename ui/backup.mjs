import { state, restore } from './store.mjs'
import { settings, syncSettings } from './feedback.mjs'
import { parseArchive } from './archive.mjs'

function download() {
  const { meals = [], mealDraft, weeks = [], weekDraft, settings: preferences = settings(), ...game } = state
  const data = { version: 1, settings: preferences, game, personal: { meals, mealDraft, weeks, weekDraft } }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  link.download = 'kangkangshiwu-' + new Date().toISOString().slice(0, 10) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export function manageBackup(home) {
  const dialog = document.getElementById('archive')
  const transfer = dialog.querySelector('#transfer')
  const overwrite = dialog.querySelector('#overwrite')
  const done = dialog.querySelector('#done')
  const notice = dialog.querySelector('#notice')
  const picker = document.createElement('input')
  picker.type = 'file'
  picker.accept = '.json,application/json'
  let pending
  function reset() {
    pending = null
    picker.value = ''
    transfer.hidden = false
    overwrite.hidden = done.hidden = true
    notice.textContent = ''
  }
  dialog.querySelector('#download').onclick = download
  dialog.querySelector('#cancel').onclick = reset
  dialog.querySelector('#upload').onclick = () => picker.click()
  picker.onchange = async () => {
    transfer.hidden = true
    notice.textContent = '正在核对存档…'
    try {
      pending = parseArchive(await picker.files[0].text())
      dialog.querySelector('#summary').textContent = `即将恢复第 ${pending.current} 关、${pending.meals.length} 份单餐和 ${pending.weeks.length} 份周计划。`
      notice.textContent = ''
      overwrite.hidden = false
      dialog.querySelector('#cancel').focus()
    } catch {
      reset()
      notice.textContent = '存档无效或版本不兼容，未更改本机记录。'
    }
  }
  dialog.querySelector('#confirm').onclick = async () => {
    overwrite.hidden = true
    notice.textContent = '正在导入…'
    try {
      await restore(pending)
    } catch {
      reset()
      notice.textContent = '无法保存，未更改本机记录。请检查浏览器存储权限和可用空间。'
      return
    }
    syncSettings()
    home()
    notice.textContent = '恢复成功，已保存到本浏览器。'
    done.hidden = false
  }
  dialog.oncancel = e => {
    if (transfer.hidden && overwrite.hidden && done.hidden) e.preventDefault()
  }
  reset()
  dialog.showModal()
}
