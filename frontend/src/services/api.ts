import type {
  LanguageType,
  ReviewQuality,
  SortOption,
  TranslationResult,
  Vocabulary,
  VocabularyCreatePayload,
  VocabularyExistsResponse,
  VocabularyFilter,
  VocabularyImportResponse,
  VocabularyPageResponse,
  VocabularyStats,
  VocabularyStatus,
  VocabularyUpdatePayload,
} from '../types/vocabulary.ts'

export const API_URL = (
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const data = await response.json().catch(() => null)
  if (!data) {
    return fallback
  }
  if (typeof data.detail === 'string') {
    return data.detail
  }
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0]
    if (first && typeof first.msg === 'string') {
      return first.msg.replace(/^Value error,\s*/i, '')
    }
  }
  return fallback
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  fallbackError = 'Request failed. Please try again.',
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, init)
  if (!response.ok) {
    const message = await parseErrorMessage(response, fallbackError)
    throw new ApiError(message, response.status)
  }
  return (await response.json()) as T
}

export async function checkBackendHealth(signal?: AbortSignal): Promise<{
  connected: boolean
  message: string
}> {
  try {
    const data = await requestJson<{ message: string }>(
      '/',
      { signal },
      'Backend unavailable',
    )
    return { connected: true, message: data.message }
  } catch {
    return { connected: false, message: 'Backend offline' }
  }
}

export async function translateText(
  text: string,
  includeExampleTranslation: boolean,
  signal?: AbortSignal,
): Promise<TranslationResult> {
  return requestJson<TranslationResult>(
    '/translate/',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        include_example_translation: includeExampleTranslation,
      }),
      signal,
    },
    'Translation failed. Please try again.',
  )
}

export async function checkVocabularyExists(
  word: string,
  language: LanguageType = 'English',
  signal?: AbortSignal,
): Promise<VocabularyExistsResponse> {
  const params = new URLSearchParams({ word, language })
  return requestJson<VocabularyExistsResponse>(
    `/vocabulary/exists?${params.toString()}`,
    { signal },
    'Failed to check duplicate vocabulary.',
  )
}

export async function createVocabulary(
  payload: VocabularyCreatePayload,
): Promise<Vocabulary> {
  return requestJson<Vocabulary>(
    '/vocabulary/',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to save vocabulary.',
  )
}

export async function fetchVocabularyStats(
  signal?: AbortSignal,
): Promise<VocabularyStats> {
  return requestJson<VocabularyStats>(
    '/vocabulary/stats',
    { signal },
    'Unable to load vocabulary statistics.',
  )
}

export interface FetchVocabularyParams {
  filter: VocabularyFilter
  query: string
  sort: SortOption
  page: number
  pageSize: number
  signal?: AbortSignal
}

export async function fetchVocabularyPage({
  filter,
  query,
  sort,
  page,
  pageSize,
  signal,
}: FetchVocabularyParams): Promise<VocabularyPageResponse> {
  const params = new URLSearchParams({
    sort,
    page: String(page),
    page_size: String(pageSize),
  })
  if (filter === 'unfamiliar' || filter === 'mastered') {
    params.set('status', filter)
  } else if (filter === 'due') {
    params.set('due_only', 'true')
  }
  if (query.trim()) {
    params.set('q', query.trim())
  }
  return requestJson<VocabularyPageResponse>(
    `/vocabulary/paginated?${params.toString()}`,
    { signal },
    'Unable to load vocabulary. Please try again.',
  )
}

export async function fetchAllVocabularies(
  signal?: AbortSignal,
): Promise<Vocabulary[]> {
  return requestJson<Vocabulary[]>(
    '/vocabulary/?limit=200',
    { signal },
    'Unable to load vocabulary list.',
  )
}

export async function fetchDueVocabularies(
  limit = 20,
  signal?: AbortSignal,
): Promise<Vocabulary[]> {
  return requestJson<Vocabulary[]>(
    `/vocabulary/review/due?limit=${limit}`,
    { signal },
    'Unable to load due review words.',
  )
}

export async function updateVocabulary(
  id: number,
  payload: VocabularyUpdatePayload,
): Promise<Vocabulary> {
  return requestJson<Vocabulary>(
    `/vocabulary/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    'Failed to update vocabulary.',
  )
}

export async function updateVocabularyStatus(
  id: number,
  status: VocabularyStatus,
): Promise<Vocabulary> {
  return requestJson<Vocabulary>(
    `/vocabulary/${id}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    },
    'Failed to update vocabulary status.',
  )
}

export async function reviewVocabulary(
  id: number,
  quality: ReviewQuality,
): Promise<Vocabulary> {
  return requestJson<Vocabulary>(
    `/vocabulary/${id}/review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quality }),
    },
    'Failed to record review.',
  )
}

export async function deleteVocabulary(id: number): Promise<void> {
  await requestJson<{ message: string }>(
    `/vocabulary/${id}`,
    { method: 'DELETE' },
    'Failed to delete vocabulary.',
  )
}

export async function exportVocabularyFile(format: 'csv' | 'json'): Promise<Blob> {
  const response = await fetch(`${API_URL}/vocabulary/export?format=${format}`)
  if (!response.ok) {
    throw new ApiError('Failed to export vocabulary.', response.status)
  }
  return response.blob()
}

export async function importVocabularyCsv(
  csvContent: string,
): Promise<VocabularyImportResponse> {
  return requestJson<VocabularyImportResponse>(
    '/vocabulary/import',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'csv', csv_content: csvContent }),
    },
    'Failed to import CSV file.',
  )
}

export async function importVocabularyJson(
  items: unknown[],
): Promise<VocabularyImportResponse> {
  return requestJson<VocabularyImportResponse>(
    '/vocabulary/import',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'json', items }),
    },
    'Failed to import JSON file.',
  )
}
