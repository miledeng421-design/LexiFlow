import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  batchUpdateVocabularies,
  checkBackendHealth,
  reviewVocabulary,
} from './api.ts'

describe('api service', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reports healthy API and database when /health/db succeeds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'healthy', database: 'connected' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const result = await checkBackendHealth()
    expect(result.connected).toBe(true)
    expect(result.dbConnected).toBe(true)
  })

  it('reports DB error when /health/db returns 503', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Database unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const result = await checkBackendHealth()
    expect(result.connected).toBe(true)
    expect(result.dbConnected).toBe(false)
  })

  it('sends mode and update_schedule on reviewVocabulary', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1, word: 'test' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    await reviewVocabulary(1, 4, { mode: 'dictation', updateSchedule: false })
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [, init] = fetchSpy.mock.calls[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      quality: 4,
      mode: 'dictation',
      update_schedule: false,
    })
  })

  it('sends batch payload to /vocabulary/batch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ affected: 2, action: 'add_tag' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const res = await batchUpdateVocabularies([1, 2], 'add_tag', 'ielts')
    expect(res).toEqual({ affected: 2, action: 'add_tag' })
    const [url, init] = fetchSpy.mock.calls[0]
    expect(String(url)).toContain('/vocabulary/batch')
    expect(JSON.parse(String(init?.body))).toEqual({
      ids: [1, 2],
      action: 'add_tag',
      tag: 'ielts',
    })
  })
})
