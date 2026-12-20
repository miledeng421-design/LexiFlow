export type LanguageType = 'English' | 'Chinese'

export type VocabularyStatus = 'unfamiliar' | 'mastered'

export type VocabularyFilter = 'all' | 'unfamiliar' | 'mastered' | 'due'

export type SortOption = 'newest' | 'oldest' | 'word_asc' | 'word_desc' | 'due'

export type ActivePage = 'translate' | 'notebook' | 'review'

export type ReviewQuality = 1 | 3 | 4 | 5

export interface Vocabulary {
  id: number
  word: string
  translation: string
  language: LanguageType
  status: VocabularyStatus
  part_of_speech: string | null
  phonetic: string | null
  example: string | null
  example_translation: string | null
  audio_url: string | null
  notes: string | null
  review_count: number
  lapses: number
  review_interval: number
  ease_factor: number
  next_review_at: string | null
  created_at: string
  updated_at: string | null
}

export interface VocabularyCreatePayload {
  word: string
  translation: string
  language: LanguageType
  part_of_speech?: string | null
  phonetic?: string | null
  example?: string | null
  example_translation?: string | null
  audio_url?: string | null
  notes?: string | null
}

export interface VocabularyUpdatePayload {
  word?: string
  translation?: string
  language?: LanguageType
  part_of_speech?: string | null
  phonetic?: string | null
  example?: string | null
  example_translation?: string | null
  audio_url?: string | null
  notes?: string | null
  status?: VocabularyStatus
}

export interface VocabularyStats {
  total: number
  unfamiliar: number
  mastered: number
  due_for_review: number
  reviewed_count: number
}

export interface VocabularyPageResponse {
  items: Vocabulary[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface VocabularyExistsResponse {
  exists: boolean
  id: number | null
  status: VocabularyStatus | null
}

export interface VocabularyImportResponse {
  imported: number
  skipped: number
  errors: string[]
}

export interface TranslationResult {
  source_language: LanguageType
  target_language: LanguageType
  original_text: string
  english_word: string | null
  is_single_word: boolean
  can_save: boolean
  suggested_word: string
  suggested_translation: string
  suggested_language: LanguageType
  translation: string
  chinese_translation: string
  part_of_speech: string | null
  phonetic: string | null
  example: string | null
  example_translation: string | null
  audio_url: string | null
  definitions: string[]
  synonyms: string[]
}
