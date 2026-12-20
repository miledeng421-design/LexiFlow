import { useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { PronounceButton } from '../components/PronounceButton.tsx'
import {
  ApiError,
  checkVocabularyExists,
  createVocabulary,
  translateText,
} from '../services/api.ts'
import type { TranslationResult } from '../types/vocabulary.ts'
import { getUtf8ByteLength } from '../utils/format.ts'

const MAX_UTF8_BYTES = 450

interface TranslatePageProps {
  onVocabularyChanged: () => void
}

export function TranslatePage({ onVocabularyChanged }: TranslatePageProps) {
  const [input, setInput] = useState('')
  const [includeExampleTranslation, setIncludeExampleTranslation] =
    useState(true)
  const [translationResult, setTranslationResult] =
    useState<TranslationResult | null>(null)
  const [recentQueries, setRecentQueries] = useState<string[]>([])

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
      setRecentQueries((prev) =>
        [query, ...prev.filter((item) => item.toLowerCase() !== query.toLowerCase())].slice(
          0,
          6,
        ),
      )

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
      })

      setAlreadySaved(true)
      setSaveSuccess(true)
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
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Translate & Capture
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Enter English or Chinese words, phrases, or short sentences. Press{' '}
          <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
            Ctrl + Enter
          </kbd>{' '}
          to translate quickly.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <span className="text-sm font-semibold text-slate-700">
            Input Text
          </span>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-500">
            <input
              type="checkbox"
              checked={includeExampleTranslation}
              onChange={(e) => setIncludeExampleTranslation(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Translate example sentences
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
          placeholder="Type an English or Chinese word, phrase, or sentence (e.g. resilient, good morning, 苹果)..."
          className="min-h-32 w-full resize-y rounded-xl border border-slate-200 p-4 text-base outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span
            className={
              isOverLimit ? 'font-medium text-red-600' : 'text-slate-400'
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
              className="font-medium text-slate-400 hover:text-slate-700"
            >
              Clear
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void runTranslate()}
          disabled={!input.trim() || isOverLimit || isTranslating}
          className="mt-4 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isTranslating ? 'Translating...' : 'Translate'}
        </button>

        {recentQueries.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400">Recent:</span>
            {recentQueries.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setInput(term)
                  void runTranslate(term)
                }}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
              >
                {term.length > 24 ? `${term.slice(0, 24)}…` : term}
              </button>
            ))}
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </div>
        )}
      </section>

      {translationResult && (
        <section
          className={`rounded-2xl border bg-white p-6 shadow-xs transition ${
            isInputDirty ? 'border-amber-200' : 'border-slate-200'
          }`}
        >
          {isInputDirty && (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
              Showing previous result for &ldquo;{translationResult.original_text}
              &rdquo;. Click Translate to update.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  {translationResult.source_language} →{' '}
                  {translationResult.target_language}
                </span>
                {!translationResult.is_single_word && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    Phrase / Sentence
                  </span>
                )}
                {translationResult.part_of_speech && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {translationResult.part_of_speech}
                  </span>
                )}
              </div>

              <h2 className="mt-1 text-2xl font-bold text-slate-900">
                {translationResult.suggested_word}
              </h2>

              {translationResult.phonetic && (
                <p className="mt-0.5 text-sm text-slate-500">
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

          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Chinese Meaning
            </p>
            <p className="mt-1.5 text-xl font-medium text-slate-800">
              {translationResult.suggested_translation}
            </p>
          </div>

          {translationResult.definitions.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                English Definitions
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {translationResult.definitions.map((def, idx) => (
                  <li key={idx}>{def}</li>
                ))}
              </ul>
            </div>
          )}

          {translationResult.synonyms.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Synonyms:
              </span>
              {translationResult.synonyms.map((syn) => (
                <button
                  key={syn}
                  type="button"
                  onClick={() => {
                    setInput(syn)
                    void runTranslate(syn)
                  }}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                >
                  {syn}
                </button>
              ))}
            </div>
          )}

          {translationResult.example && (
            <div className="mt-5 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Example Sentence
              </p>
              <p className="mt-1.5 text-sm text-slate-800">
                {translationResult.example}
              </p>
              {translationResult.example_translation && (
                <p className="mt-1.5 text-sm text-slate-500">
                  {translationResult.example_translation}
                </p>
              )}
            </div>
          )}

          <div className="mt-5">
            {translationResult.can_save ? (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={alreadySaved || isSaving}
                className={`w-full rounded-xl py-3 text-sm font-semibold transition ${
                  alreadySaved
                    ? 'cursor-not-allowed bg-emerald-50 text-emerald-700'
                    : 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50'
                }`}
              >
                {alreadySaved
                  ? saveSuccess
                    ? '✓ Saved to Notebook'
                    : '✓ Already in Notebook'
                  : isSaving
                    ? 'Saving...'
                    : '+ Add to Notebook'}
              </button>
            ) : (
              <p className="rounded-xl bg-slate-100 px-4 py-3 text-center text-xs text-slate-500">
                This text exceeds notebook length limits (100 chars English /
                255 chars meaning) and cannot be saved as a flashcard.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
