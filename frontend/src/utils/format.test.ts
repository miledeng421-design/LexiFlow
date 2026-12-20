import { describe, expect, it } from 'vitest'
import {
  formatNextReview,
  getUtf8ByteLength,
  parseTagsInput,
} from './format.ts'

describe('format utilities', () => {
  it('calculates UTF-8 byte length accurately for English and Chinese', () => {
    expect(getUtf8ByteLength('hello')).toBe(5)
    expect(getUtf8ByteLength('苹果')).toBe(6)
    expect(getUtf8ByteLength('a中')).toBe(4)
  })

  it('normalizes, deduplicates, and caps tags from English and Chinese commas', () => {
    expect(parseTagsInput(' IELTS, work ，ielts , Daily ')).toEqual([
      'ielts',
      'work',
      'daily',
    ])
    expect(parseTagsInput('   ')).toEqual([])
  })

  it('formats due and upcoming review timestamps', () => {
    expect(formatNextReview(null)).toEqual({ label: 'Due now', isDue: true })
    const past = new Date(Date.now() - 60_000).toISOString()
    expect(formatNextReview(past)).toEqual({ label: 'Due now', isDue: true })

    const inTwoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString()
    const upcoming = formatNextReview(inTwoDays)
    expect(upcoming.isDue).toBe(false)
    expect(upcoming.label).toContain('In')
  })
})
