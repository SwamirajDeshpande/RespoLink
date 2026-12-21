import { describe, expect, it } from 'vitest'
import { formatDistance, formatEta, humanize, telHref, timeAgo } from '../utils/format'

describe('format helpers', () => {
  it('formats ETAs', () => {
    expect(formatEta(null)).toBe('—')
    expect(formatEta(30)).toBe('< 1 min')
    expect(formatEta(385)).toBe('6 min')
    expect(formatEta(3900)).toBe('1 h 5 min')
  })
  it('formats distances', () => {
    expect(formatDistance(420.4)).toBe('420 m')
    expect(formatDistance(2558)).toBe('2.6 km')
  })
  it('humanizes enum codes', () => {
    expect(humanize('PENDING_VERIFICATION')).toBe('Pending Verification')
  })
  it('reports relative time', () => {
    const now = Date.parse('2026-01-01T12:00:00Z')
    expect(timeAgo('2026-01-01T11:59:55Z', now)).toBe('just now')
    expect(timeAgo('2026-01-01T11:55:00Z', now)).toBe('5 min ago')
    expect(timeAgo(null, now)).toBe('never')
  })
  it('builds tel: links without spaces', () => {
    expect(telHref('+91 20 5550 0101')).toBe('tel:+912055500101')
  })
})
