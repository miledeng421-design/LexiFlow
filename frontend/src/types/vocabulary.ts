export type LanguageType = 'English' | 'Chinese'

export type VocabularyStatus = 'unfamiliar' | 'mastered'

export type VocabularyFilter = 'all' | 'unfamiliar' | 'mastered' | 'due'

export type SortOption = 'newest' | 'oldest' | 'word_asc' | 'word_desc' | 'due'

export type ActivePage = 'translate' | 'notebook' | 'review' | 'stats'

export type ReviewQuality = 1 | 3 | 4 | 5

export type ReviewModeType = 'flashcard' | 'quiz' | 'dictation'

export type BatchActionType =
  | 'delete'
  | 'mark_mastered'
  | 'mark_unfamiliar'
  | 'add_tag'
  | 'remove_tag'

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
  tags: string[]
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
  tags?: string[]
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
  tags?: string[]
  status?: VocabularyStatus
}

export interface VocabularyStats {
  total: number
  unfamiliar: number
  mastered: number
  due_for_review: number
  reviewed_count: number
}

export interface TagCountItem {
  tag: string
  count: number
}

export interface DailyActivityItem {
  date: string
  reviews: number
  correct: number
}

export interface VocabularyAnalytics {
  current_streak: number
  longest_streak: number
  total_reviews: number
  today_reviews: number
  accuracy_rate: number
  daily_activity: DailyActivityItem[]
  total_words: number
  mastered_words: number
  unfamiliar_words: number
  due_words: number
  top_tags: TagCountItem[]
}

export interface BatchVocabularyResponse {
  affected: number
  action: BatchActionType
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
