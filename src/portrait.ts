import { useSyncExternalStore } from 'react'
import { marks, themeOf, seedOf, type Repo } from './model'

export const portraitName = (name: string) =>
  name === 'C#'
    ? 'csharp'
    : name === 'C++'
      ? 'cpp'
      : Object.hasOwn(marks, name) || name === 'PowerShell'
        ? name.toLowerCase()
        : 'other'
export const portrait = (name: string) => './portraits/' + portraitName(name) + '.webp'
export const stampName = (r: Repo) =>
  'world-' + seedOf(r.url + '|' + r.languages.map((l) => l.name + l.size).join('|')).toString(36)
// Keep only a small session cache of encoded images, never meshes or GPU resources.
const live = new Map<string, string>()
const listeners = new Set<() => void>()
let revision = 0
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const useLiveMiniatures = () => useSyncExternalStore(subscribe, () => revision)
export const hasMiniature = (key: string) => live.has(key)
export function rememberMiniature(key: string, src: string) {
  live.set(key, src)
  if (live.size > 96) live.delete(live.keys().next().value!)
  revision++
  listeners.forEach((notify) => notify())
}
export const miniature = (r: Repo, snapshot = false) => {
  const main = r.languages[0]?.name
  if (snapshot) return './portraits/' + stampName(r) + '.webp'
  const captured = live.get(stampName(r))
  if (captured) return captured
  if (!main || !Object.hasOwn(marks, main)) return landscape(r)
  return './portraits/mini-' + portraitName(main) + '.webp'
}
export const landscape = (r: Repo) => './portraits/' + (r.isEmpty ? 'empty' : themeOf(r)) + '.webp'
