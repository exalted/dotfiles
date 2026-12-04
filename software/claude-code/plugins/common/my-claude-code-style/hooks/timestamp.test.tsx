import { expect, test } from 'claude-code/testing'

import { formatStamp } from './timestamp'

const at = (...parts: [number, number, number, number, number]) => new Date(...parts).getTime()

test('a message from today shows the local time alone', async () => {
  const utc = new Date(at(2026, 11, 3, 17, 3)).toISOString()
  expect(formatStamp(utc, at(2026, 11, 3, 23, 59))).toBe('17:03')
})

test('a message from another day shows the date first', async () => {
  const utc = new Date(at(2026, 11, 2, 9, 5)).toISOString()
  expect(formatStamp(utc, at(2026, 11, 3, 8, 0))).toBe('Dec 2, 09:05')
})
