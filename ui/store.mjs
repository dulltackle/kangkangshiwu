const warning = message => {
  document.getElementById('warning').textContent = message
}

const failure = '本机存档不可用，请检查浏览器存储权限和可用空间后刷新。'
const draftKey = 'kitchen-pending'
let db, revision, writing, pending = 0
async function load() {
  const request = indexedDB.open('kangkangshiwu', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('kitchen')
  const opened = await new Promise((resolve, reject) => {
    request.onerror = reject
    request.onsuccess = () => resolve(request.result)
  })
  return new Promise((resolve, reject) => {
    const transaction = opened.transaction('kitchen')
    const store = transaction.objectStore('kitchen')
    const read = store.get('local')
    const version = store.get('revision')
    transaction.onabort = reject
    transaction.oncomplete = () => {
      db = opened
      revision = version.result ?? null
      resolve(read.result)
    }
  })
}

async function resume() {
  const saved = await load()
  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey))
    if (!draft) return saved
    sessionStorage.removeItem(draftKey)
    if (draft.revision === revision || draft.writing === revision) {
      await write(draft.data)
      return draft.data
    }
  } catch {
    warning(failure)
  }
  return saved
}

export let state = await resume().catch(() => warning(failure)) || { current: 1, stars: {}, games: {} }

window.addEventListener('pagehide', () => {
  if (!pending) return
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({ revision, writing, data: state }))
  } catch {
    warning(failure)
  }
})

function write(data, importing = false) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error(failure))
    const transaction = db.transaction('kitchen', 'readwrite')
    const store = transaction.objectStore('kitchen')
    const version = store.get('revision')
    version.onsuccess = () => {
      if ((version.result ?? null) !== revision) {
        const result = importing ? '导入已取消' : '本页未保存'
        reject(new Error('其他页面已更新存档，' + result + '。请刷新后重试。'))
        transaction.abort()
        return
      }
      store.put(data, 'local')
      writing = crypto.getRandomValues(new Uint32Array(4)).join('-')
      store.put(writing, 'revision')
      transaction.commit()
    }
    transaction.oncomplete = () => {
      revision = writing
      writing = undefined
      resolve()
    }
    transaction.onabort = () => reject(new Error(failure))
  })
}

export function save() {
  pending++
  write(state).catch(error => warning(error.message)).finally(() => pending--)
}

export async function restore(data) {
  await write(data, true)
  state = data
}
