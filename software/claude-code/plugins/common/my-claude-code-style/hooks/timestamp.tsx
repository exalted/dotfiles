import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Stamp } from '../types'

const STORE_KEY = 'stamps-1'
const MAX_STAMPS = 5000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The engine shows a mod no time for a message, and an organization's policy plugin may
// skip a personal mod's session.append hook. So a message's time is when this plugin
// first draws it: the send or receive time for a new message, none for one drawn before.
export const stamps = atom({ plugin: 'my-claude-code-style', key: 'stamps' } as const, [], { shape: 'stamps-1' })

const isStampList = (value: unknown): value is Stamp[] =>
  Array.isArray(value) && value.every(item => typeof item?.id === 'string' && typeof item?.utc === 'string')

const merge = (older: Stamp[], newer: Stamp[]) => {
  const byId = new Map(older.map(stamp => [stamp.id, stamp]))
  for (const stamp of newer) {
    if (!byId.has(stamp.id)) {
      byId.set(stamp.id, stamp)
    }
  }

  return [...byId.values()].slice(-MAX_STAMPS)
}

const pad = (n: number) => String(n).padStart(2, '0')

// Local time, with the date in front when the message is from another day.
export const formatStamp = (utc: string, nowMs: number) => {
  const date = new Date(utc)
  const now = new Date(nowMs)
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const isToday =
    date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()

  return isToday ? time : `${MONTHS[date.getMonth()]} ${date.getDate()}, ${time}`
}

export async function loadStamps($: EngineInterface) {
  const saved = await $.store.get(STORE_KEY)
  if (isStampList(saved)) {
    await update($, stamps, list => merge(saved, list))
  }
}

// Resolves the message's local time to show, or null before its first sighting lands.
export async function stampLabel($: EngineInterface, id: string) {
  const match = (await read($, stamps)).find(stamp => stamp.id === id)
  if (match) {
    return formatStamp(match.utc, await $.clock.now())
  }

  // A render hook may not write state, so the first sighting is recorded from a timer.
  $.clock.after(0, async () => {
    const stamp: Stamp = { id, utc: new Date(await $.clock.now()).toISOString() }
    let session: Stamp[] = []
    await update($, stamps, list => (session = merge(list, [stamp])))
    const saved = await $.store.get(STORE_KEY)
    await $.store.set(STORE_KEY, merge(isStampList(saved) ? saved : [], session))
  })

  return null
}
