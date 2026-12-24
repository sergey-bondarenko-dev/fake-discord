const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('sideband-media', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('files')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function transaction<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('files', mode)
    const request = operation(tx.objectStore('files'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}
export const getFile = (id: string) => transaction<File | undefined>('readonly', store => store.get(id))
export const putFile = (id: string, file: File) => transaction('readwrite', store => store.put(file, id))
export const removeFile = (id: string) => transaction('readwrite', store => store.delete(id))
