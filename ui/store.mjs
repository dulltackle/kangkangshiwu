const warning = () => {
  document.getElementById('warning').textContent = '本机保存失败，请检查浏览器存储权限和可用空间。'
}

let db
async function load() {
  const request = indexedDB.open('kangkangshiwu', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('kitchen')
  return new Promise((resolve, reject) => {
    request.onerror = reject
    request.onsuccess = () => {
      db = request.result
      const read = db.transaction('kitchen').objectStore('kitchen').get('local')
      read.onsuccess = () => resolve(read.result)
      read.onerror = reject
    }
  })
}

export const state = await load().catch(warning) || { current: 1, stars: {}, games: {} }

export function save() {
  if (!db) return
  const transaction = db.transaction('kitchen', 'readwrite')
  transaction.objectStore('kitchen').put(state, 'local')
  transaction.onabort = warning
  transaction.commit()
}
