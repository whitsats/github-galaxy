import type { Contributor } from './api'

export type RosterMember = Contributor & { isHost?: boolean }
const trims = ['#42d3bf', '#56acff', '#af91ef']

export function crewTrim(person: RosterMember, seat: number) {
  return person.isHost ? '#ff9135' : trims[seat % trims.length]
}

export function ownsGalaxy(viewer: string | undefined, login: string) {
  return !!viewer && viewer.toLowerCase() === login.toLowerCase()
}

// The directory records real contributions even when the owner is playing.
// Only the room excludes the owner's double. A guest always has a host,
// including before the first response or when GitHub is unavailable.
export function rosterFor(
  contributors: Contributor[],
  login: string,
  avatarUrl: string | undefined,
  self: boolean,
) {
  const owner = login.toLowerCase()
  const others: RosterMember[] = []
  let record: Contributor | undefined
  for (const member of contributors) {
    if (member.login.toLowerCase() === owner) record ??= member
    else others.push(member)
  }
  const host: RosterMember = { ...record, login, avatarUrl: record?.avatarUrl || avatarUrl, isHost: true }
  const all = self && !record ? others : [host, ...others]
  return { all, seats: self ? others : all }
}
