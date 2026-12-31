import type { RosterMember } from './roster'

export type RoomKind = 'cabin' | 'archive'
export const entryMs = 460
export type ArchiveTab = 'timeline' | 'readme' | 'crew'
export type Exhibit = 'badges' | 'stamps' | 'album' | 'species' | ArchiveTab
export type Stop = { id: Exhibit; x: number; z: number; title: string }
export const stops: Record<RoomKind, Stop[]> = {
  cabin: [
    { id: 'badges', x: -2.85, z: -1.36, title: '小徽章' },
    { id: 'stamps', x: -0.95, z: -1.8, title: '纪念章' },
    { id: 'album', x: 0.95, z: -1.8, title: '相册本' },
    { id: 'species', x: 2.85, z: -1.36, title: '小生物' },
  ],
  archive: [
    { id: 'timeline', x: -2.75, z: -1.36, title: '仓库时间线' },
    { id: 'readme', x: 0, z: -1.8, title: 'README' },
    { id: 'crew', x: 2.75, z: -1.36, title: '贡献者' },
  ],
}

export const crewZ = 0.07
export function nearbyExhibit(kind: RoomKind, x: number, z: number) {
  if (z >= 0.36) return
  // The centre aisle is exactly halfway between the album and the globe.
  const nearest = stops[kind].reduce((a, b) => (Math.abs(x - a.x) <= Math.abs(x - b.x) ? a : b))
  return Math.abs(x - nearest.x) <= 1 ? nearest.id : undefined
}

export function crewX(i: number, total: number) {
  return (i - (total - 1) / 2) * 2.15
}

export type RoomVisit = {
  kind: RoomKind
  closeUp: boolean
  members: RosterMember[]
  onTravel: (login: string) => void
  onExhibit: (id: Exhibit) => void
  onNear: (id?: Exhibit) => void
  highlighted?: string
  blocked: boolean
  entering?: number
}

// Reserve the back strip for display cases. Walkers can slide around the crew.
export function roomStep(x: number, z: number, members: number) {
  const clampX = (v: number) => Math.max(-3.05, Math.min(3.05, v))
  const clampZ = (v: number) => Math.max(Math.abs(x) > 1.79 ? -0.39 : -0.91, Math.min(2.12, v))
  x = clampX(x)
  z = clampZ(z)
  const radius = 0.73
  for (let i = 0; i < members; i++) {
    const center = crewX(i, members)
    const dx = x - center
    const dz = z - crewZ
    const distance = Math.hypot(dx, dz)
    if (distance >= radius) continue
    x = center + (distance ? (dx / distance) * radius : 0)
    const projected = crewZ + (distance ? dz / distance : 1) * radius
    z = clampZ(projected)
    // Behind a seat the display case can block the radial push. Slide to
    // the side along the case so a newly arriving crew never overlaps us.
    if (z !== projected) {
      x = center + (Math.sign(dx) || -Math.sign(center)) * Math.sqrt(radius ** 2 - (z - crewZ) ** 2)
    }
  }
  return { x: clampX(x), z: clampZ(z) }
}
