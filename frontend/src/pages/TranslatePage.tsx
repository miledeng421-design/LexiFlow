import { useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { PronounceButton } from '../components/PronounceButton.tsx'
import { useI18n, useToast } from '../contexts/appContexts.ts'
import {
  ApiError,
  checkVocabularyExists,
  createVocabulary,
  translateText,
} from '../services/api.ts'
import type { TranslationResult } from '../types/vocabulary.ts'
import { getUtf8ByteLength, parseTagsInput } from '../utils/format.ts'

const MAX_UTF8_BYTES = 450
const RECENT_STORAGE_KEY = 'lexiflow_recent_queries'

function loadRecentQueries(): string[] {
  if (typeof window === 'undefined') {
    return []
  }
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string').slice(0, 6)
    }
  } catch {
    // Ignore storage read errors
  }
  return []
}

function saveRecentQueries(queries: string[]): void {
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(queries))
  } catch {
    // Ignore storage write errors
  }
}

interface TranslatePageProps {
  onVocabularyChanged: () => void
}

export function TranslatePage({ onVocabularyChanged }: TranslatePageProps) {
  const { t } = useI18n()
  const { showToast } = useToast()

  const [input, setInput] = useState('')
  const [includeExampleTranslation, setIncludeExampleTranslation] =
    useState(true)
  const [tagsInput, setTagsInput] = useState('')
  const [translationResult, setTranslationResult] =
    useState<TranslationResult | null>(null)
  const [recentQueries, setRecentQueries] = useState<string[]>(loadRecentQueries)

  const [isTranslating, setIsTranslating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [alreadySaved, setAlreadySaved] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const byteCount = useMemo(() => getUtf8ByteLength(input.trim()), [input])
  const isOverLimit = byteCount > MAX_UTF8_BYTES
  const isInputDirty =
    translationResult !== null &&
    input.trim() !== translationResult.original_text.trim()

  const runTranslate = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim()
    if (!query) {
      return
    }
    if (getUtf8ByteLength(query) > MAX_UTF8_BYTES) {
      setErrorMessage(
        `Text exceeds ${MAX_UTF8_BYTES} UTF-8 bytes (approx. 150 Chinese characters or 450 English characters).`,
      )
      return
    }

    try {
      setIsTranslating(true)
      setErrorMessage('')
      setSaveSuccess(false)
      setAlreadySaved(false)

      const data = await translateText(query, includeExampleTranslation)
      setTranslationResult(data)
      setRecentQueries((prev) => {
        const next = [
          query,
          ...prev.filter((item) => item.toLowerCase() !== query.toLowerCase()),
        ].slice(0, 6)
        saveRecentQueries(next)
        return next
      })

      if (data.can_save && data.suggested_word.trim()) {
        try {
          const check = await checkVocabularyExists(
            data.suggested_word.trim(),
            data.suggested_language,
          )
          setAlreadySaved(check.exists)
        } catch {
          setAlreadySaved(false)
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to translate. Please try again.',
      )
    } finally {
      setIsTranslating(false)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      void runTranslate()
    }
  }

  const handleSave = async () => {
    if (!translationResult || !translationResult.can_save || alreadySaved) {
      return
    }

    try {
      setIsSaving(true)
      setErrorMessage('')
      setSaveSuccess(false)

      await createVocabulary({
        word: translationResult.suggested_word,
        translation: translationResult.suggested_translation,
        language: translationResult.suggested_language,
        part_of_speech: translationResult.part_of_speech,
        phonetic: translationResult.phonetic,
        example: translationResult.example,
        example_translation: translationResult.example_translation,
        audio_url: translationResult.audio_url,
        tags: parseTagsInput(tagsInput),
      })

      setAlreadySaved(true)
      setSaveSuccess(true)
      setTagsInput('')
      showToast(t('savedToNotebook'), 'success')
      onVocabularyChanged()
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setAlreadySaved(true)
        return
      }
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to save this entry. Please try again.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t('translateTitle')}
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {t('translateSubtitle')} {t('translateShortcutHint')}
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {t('inputText')}
          </span>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <input
              type="checkbox"
              checked={includeExampleTranslation}
              onChange={(e) => setIncludeExampleTranslation(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
            />
            {t('translateExamples')}
          </label>
        </div>

        <textarea
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            if (errorMessage) {
              setErrorMessage('')
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('inputPlaceholder')}
          className="min-h-32 w-full resize-y rounded-xl border border-slate-200 bg-white p-4 text-base text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-blue-900"
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span
            className={
              isOverLimit
                ? 'font-medium text-red-600 dark:text-red-400'
                : 'text-slate-400 dark:text-slate-500'
            }
          >
            {byteCount} / {MAX_UTF8_BYTES} bytes
            {isOverLimit && ' — too long for translation API'}
          </span>

          {input && (
            <button
              type="button"
              onClick={() => {
                setInput('')
                setTranslationResult(null)
                setErrorMessage('')
                setAlreadySaved(false)
                setSaveSuccess(false)
              }}
              className="font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              {t('clear')}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void runTranslate()}
          disabled={!input.trim() || isOverLimit || isTranslating}
          className="mt-4 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isTranslating ? t('translating') : t('translate')}
        </button>

        {recentQueries.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
              {t('recent')}
            </span>
            {recentQueries.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setInput(term)
                  void runTranslate(term)
                }}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-800 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
              >
                {term.length > 24 ? `${term.slice(0, 24)}…` : term}
              </button>
            ))}
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            {errorMessage}
          </div>
        )}
      </section>

      {translationResult && (
        <section
          className={`rounded-2xl border bg-white p-6 shadow-xs transition dark:bg-slate-900 ${
            isInputDirty
              ? 'border-amber-200 dark:border-amber-800'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {isInputDirty && (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              Showing previous result for &ldquo;{translationResult.original_text}
              &rdquo;. Click Translate to update.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  {translationResult.source_language} →{' '}
                  {translationResult.target_language}
                </span>
                {!translationResult.is_single_word && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {t('phraseOrSentence')}
                  </span>
                )}
                {translationResult.part_of_speech && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {translationResult.part_of_speech}
                  </span>
                )}
              </div>

              <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                {translationResult.suggested_word}
              </h2>

              {translationResult.phonetic && (
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  {translationResult.phonetic}
                </p>
              )}
            </div>

            <PronounceButton
              text={translationResult.suggested_word}
              language="English"
              audioUrl={translationResult.audio_url}
              onError={setErrorMessage}
            />
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
              {t('chineseMeaning')}
            </p>
            <p className="mt-1.5 text-xl font-medium text-slate-800 dark:text-slate-100">
              {translationResult.suggested_translation}
            </p>
          </div>

          {translationResult.definitions.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                {t('englishDefinitions')}
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                {translationResult.definitions.map((def, idx) => (
                  <li key={idx}>{def}</li>
                ))}
              </ul>
            </div>
          )}

          {translationResult.synonyms.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                {t('synonyms')}
              </span>
              {translationResult.synonyms.map((syn) => (
                <button
                  key={syn}
                  type="button"
                  onClick={() => {
                    setInput(syn)
                    void runTranslate(syn)
                  }}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
                >
                  {syn}
                </button>
              ))}
            </div>
          )}

          {translationResult.example && (
            <div className="mt-5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                {t('exampleSentence')}
              </p>
              <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200">
                {translationResult.example}
              </p>
              {translationResult.example_translation && (
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  {translationResult.example_translation}
                </p>
              )}
            </div>
          )}

          <div className="mt-5 space-y-3">
            {translationResult.can_save && !alreadySaved && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t('tagsOptional')}
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder={t('tagsPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-blue-900"
                />
              </div>
            )}

            {translationResult.can_save ? (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={alreadySaved || isSaving}
                className={`w-full rounded-xl py-3 text-sm font-semibold transition ${
                  alreadySaved
                    ? 'cursor-not-allowed bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50'
                }`}
              >
                {alreadySaved
                  ? saveSuccess
                    ? t('savedToNotebook')
                    : t('alreadyInNotebook')
                  : isSaving
                    ? t('saving')
                    : t('addToNotebook')}
              </button>
            ) : (
              <p className="rounded-xl bg-slate-100 px-4 py-3 text-center text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {t('cannotSaveTooLong')}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
