import type { Theme } from './model'
import type { SkyMood } from './critterTalk'

export type AlbumPhoto = {
  id: string
  owner: string
  repoName: string
  theme: Theme
  mood: SkyMood
  createdAt: number
  dataUrl: string
}

export type GalaxyStamp = {
  login: string
  avatarUrl: string
  totalRepos?: number
  visitedRepos: number
  lastVisitAt: number
  theme: Theme
}

const DB_NAME = 'codeorbit-base'
const STORE = 'album'
const CREATED_AT = 'createdAt'
export const MAX_PHOTOS = 48

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const idb = globalThis.indexedDB
    if (!idb) {
      reject(new Error('Album storage unavailable'))
      return
    }
    const req = idb.open(DB_NAME, 2)
    let blocked = false
    req.onupgradeneeded = () => {
      // IndexedDB populates the new index from existing v1 photos during the upgrade.
      const store = req.result.objectStoreNames.contains(STORE)
        ? req.transaction!.objectStore(STORE)
        : req.result.createObjectStore(STORE, { keyPath: 'id' })
      if (!store.indexNames.contains(CREATED_AT)) store.createIndex(CREATED_AT, CREATED_AT)
    }
    req.onsuccess = () => {
      const db = req.result
      if (blocked) return db.close()
      db.onversionchange = () => db.close()
      resolve(db)
    }
    req.onerror = () => reject(req.error)
    req.onblocked = () => {
      blocked = true
      reject(new Error('Album storage blocked'))
    }
  })
}

export async function loadAlbumPhotos(): Promise<AlbumPhoto[]> {
  try {
    const db = await openDb()
    const rows = await new Promise<AlbumPhoto[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).getAll()
      tx.oncomplete = () => resolve((req.result as AlbumPhoto[]) || [])
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    }).finally(() => db.close())
    return rows.sort((a, b) => b.createdAt - a.createdAt)
  } catch {
    return []
  }
}

async function writeAlbum(change: (store: IDBObjectStore) => void): Promise<boolean> {
  try {
    const db = await openDb()
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.oncomplete = () => resolve(true)
      tx.onabort = tx.onerror = () => resolve(false)
      try {
        change(tx.objectStore(STORE))
      } catch {
        tx.abort()
      }
    }).finally(() => db.close())
  } catch {
    return false
  }
}

export function saveAlbumPhoto(photo: AlbumPhoto): Promise<boolean> {
  return writeAlbum((store) => {
    store.put(photo)
    // The index returns IDs oldest first, without cloning the PNGs back into memory.
    const keys = store.index(CREATED_AT).getAllKeys()
    keys.onsuccess = () => {
      const overflow = keys.result.length - MAX_PHOTOS
      if (overflow <= 0) return
      // Keep the new capture even when timestamps tie or the device clock changed.
      const previous = keys.result.filter((id) => id !== photo.id)
      for (const id of previous.slice(0, overflow)) store.delete(id)
    }
  })
}

export function deleteAlbumPhoto(id: string): Promise<boolean> {
  return writeAlbum((store) => store.delete(id))
}
