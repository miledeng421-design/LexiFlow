import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { PronounceButton } from '../components/PronounceButton.tsx'
import { useI18n } from '../contexts/appContexts.ts'
import {
  fetchAllVocabularies,
  fetchDueVocabularies,
  fetchVocabularyTags,
  reviewVocabulary,
} from '../services/api.ts'
import type {
  ReviewQuality,
  TagCountItem,
  Vocabulary,
} from '../types/vocabulary.ts'
import { playPronunciation } from '../utils/speech.ts'

type PracticeTab = 'flashcards' | 'quiz' | 'dictation'

interface QuizQuestion {
  target: Vocabulary
  options: Vocabulary[]
}

interface ReviewPageProps {
  onVocabularyChanged: () => void
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = copy[i]
    copy[i] = copy[j]
    copy[j] = temp
  }
  return copy
}

function buildQuizQuestions(
  targetsPool: Vocabulary[],
  distractorPool: Vocabulary[],
  maxCount = 10,
): QuizQuestion[] {
  if (distractorPool.length < 4 || targetsPool.length === 0) {
    return []
  }
  const targets = shuffle(targetsPool).slice(
    0,
    Math.min(maxCount, targetsPool.length),
  )
  return targets.map((target) => {
    const distractors = shuffle(
      distractorPool.filter((w) => w.id !== target.id),
    ).slice(0, 3)
    return {
      target,
      options: shuffle([target, ...distractors]),
    }
  })
}

function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function ReviewPage({ onVocabularyChanged }: ReviewPageProps) {
  const { t } = useI18n()

  const [mode, setMode] = useState<PracticeTab>('flashcards')
  const [reverseCard, setReverseCard] = useState(false)
  const [syncSchedule, setSyncSchedule] = useState(true)
  const [selectedTag, setSelectedTag] = useState<string>('')
  const [tags, setTags] = useState<TagCountItem[]>([])

  // Flashcard state
  const [dueQueue, setDueQueue] = useState<Vocabulary[]>([])
  const [cardIndex, setCardIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sessionReviewed, setSessionReviewed] = useState(0)

  // Shared pool
  const [allWords, setAllWords] = useState<Vocabulary[]>([])

  // Quiz state
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([])
  const [quizIndex, setQuizIndex] = useState(0)
  const [selectedOptionId, setSelectedOptionId] = useState<number | null>(null)
  const [quizScore, setQuizScore] = useState(0)
  const [quizWrongWords, setQuizWrongWords] = useState<Vocabulary[]>([])

  // Dictation state
  const [dictQueue, setDictQueue] = useState<Vocabulary[]>([])
  const [dictIndex, setDictIndex] = useState(0)
  const [dictInput, setDictInput] = useState('')
  const [dictChecked, setDictChecked] = useState<'correct' | 'wrong' | null>(null)
  const [dictScore, setDictScore] = useState(0)
  const [dictWrongWords, setDictWrongWords] = useState<Vocabulary[]>([])
  const [showHint, setShowHint] = useState(false)

  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const tagParam = selectedTag || null

    Promise.all([
      fetchDueVocabularies(25, controller.signal, tagParam),
      fetchAllVocabularies(controller.signal, tagParam),
      fetchVocabularyTags(controller.signal),
    ])
      .then(([due, all, tagsData]) => {
        if (!active) return
        setDueQueue(due)
        setCardIndex(0)
        setIsFlipped(false)
        setSessionReviewed(0)
        setAllWords(all)
        setTags(tagsData)

        setQuizQuestions(buildQuizQuestions(all, all, 10))
        setQuizIndex(0)
        setSelectedOptionId(null)
        setQuizScore(0)
        setQuizWrongWords([])

        setDictQueue(shuffle(all).slice(0, 10))
        setDictIndex(0)
        setDictInput('')
        setDictChecked(null)
        setDictScore(0)
        setDictWrongWords([])
        setShowHint(false)
        setErrorMessage('')
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Unable to load review session.',
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [selectedTag])

  const currentCard = dueQueue[cardIndex] ?? null

  const handleRate = useCallback(
    async (quality: ReviewQuality) => {
      if (!currentCard || isSubmitting) {
        return
      }
      try {
        setIsSubmitting(true)
        setErrorMessage('')
        await reviewVocabulary(currentCard.id, quality, {
          mode: 'flashcard',
          updateSchedule: true,
        })
        setIsFlipped(false)
        setSessionReviewed((count) => count + 1)

        // If user clicked Again (1), re-queue this card at the end of current session
        if (quality === 1) {
          setDueQueue((prev) => [...prev, currentCard])
        }

        setCardIndex((idx) => idx + 1)
        onVocabularyChanged()
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Failed to save rating.',
        )
      } finally {
        setIsSubmitting(false)
      }
    },
    [currentCard, isSubmitting, onVocabularyChanged],
  )

  const currentQuiz = quizQuestions[quizIndex] ?? null
  const isQuizComplete =
    quizQuestions.length > 0 && quizIndex >= quizQuestions.length

  const handleQuizAnswer = useCallback(
    (option: Vocabulary) => {
      if (!currentQuiz || selectedOptionId !== null) return
      setSelectedOptionId(option.id)
      const isCorrect = option.id === currentQuiz.target.id
      if (isCorrect) {
        setQuizScore((s) => s + 1)
      } else {
        setQuizWrongWords((prev) =>
          prev.some((w) => w.id === currentQuiz.target.id)
            ? prev
            : [...prev, currentQuiz.target],
        )
      }
      void reviewVocabulary(currentQuiz.target.id, isCorrect ? 4 : 1, {
        mode: 'quiz',
        updateSchedule: syncSchedule,
      })
        .then(() => {
          if (syncSchedule) onVocabularyChanged()
        })
        .catch(() => {
          // Non-blocking review log error
        })
    },
    [currentQuiz, selectedOptionId, syncSchedule, onVocabularyChanged],
  )

  // Keyboard shortcuts for flashcards & quiz
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return
      }

      if (mode === 'flashcards' && currentCard) {
        if (event.code === 'Space') {
          event.preventDefault()
          setIsFlipped((prev) => !prev)
        } else if (isFlipped && !isSubmitting) {
          if (event.key === '1') void handleRate(1)
          if (event.key === '2') void handleRate(3)
          if (event.key === '3') void handleRate(4)
          if (event.key === '4') void handleRate(5)
        }
      } else if (mode === 'quiz' && currentQuiz) {
        if (selectedOptionId === null) {
          const idx = Number(event.key) - 1
          if (idx >= 0 && idx < currentQuiz.options.length) {
            handleQuizAnswer(currentQuiz.options[idx])
          }
        } else if (event.key === 'Enter' || event.code === 'Space') {
          event.preventDefault()
          setSelectedOptionId(null)
          setQuizIndex((i) => i + 1)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    mode,
    currentCard,
    isFlipped,
    isSubmitting,
    handleRate,
    currentQuiz,
    selectedOptionId,
    handleQuizAnswer,
  ])

  const startPracticeAllFlashcards = () => {
    if (allWords.length === 0) return
    setDueQueue(shuffle(allWords).slice(0, 20))
    setCardIndex(0)
    setIsFlipped(false)
    setSessionReviewed(0)
  }

  const restartQuiz = (customPool?: Vocabulary[]) => {
    const targets = customPool && customPool.length > 0 ? customPool : allWords
    setQuizQuestions(buildQuizQuestions(targets, allWords, 10))
    setQuizIndex(0)
    setSelectedOptionId(null)
    setQuizScore(0)
    setQuizWrongWords([])
  }

  // Dictation helpers
  const currentDict = dictQueue[dictIndex] ?? null
  const isDictComplete = dictQueue.length > 0 && dictIndex >= dictQueue.length

  const restartDictation = (customPool?: Vocabulary[]) => {
    const pool = customPool && customPool.length > 0 ? customPool : allWords
    setDictQueue(shuffle(pool).slice(0, 10))
    setDictIndex(0)
    setDictInput('')
    setDictChecked(null)
    setDictScore(0)
    setDictWrongWords([])
    setShowHint(false)
  }

  const handleDictSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!currentDict) return

    if (dictChecked !== null) {
      setDictIndex((idx) => idx + 1)
      setDictInput('')
      setDictChecked(null)
      setShowHint(false)
      return
    }

    if (!dictInput.trim()) return

    const isCorrect =
      normalizeAnswer(dictInput) === normalizeAnswer(currentDict.word)
    setDictChecked(isCorrect ? 'correct' : 'wrong')
    if (isCorrect) {
      setDictScore((s) => s + 1)
    } else {
      setDictWrongWords((prev) =>
        prev.some((w) => w.id === currentDict.id) ? prev : [...prev, currentDict],
      )
    }

    void reviewVocabulary(currentDict.id, isCorrect ? 4 : 1, {
      mode: 'dictation',
      updateSchedule: syncSchedule,
    })
      .then(() => {
        if (syncSchedule) onVocabularyChanged()
      })
      .catch(() => {
        // Non-blocking review log error
      })
  }

  const getDictHint = (word: string) => {
    if (word.length <= 2) return `${word[0]}…`
    return `${word[0]}${'_'.repeat(Math.min(word.length - 2, 8))}${word[word.length - 1]} (${word.length})`
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('reviewTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('reviewSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tags.length > 0 && (
            <select
              value={selectedTag}
              onChange={(e) => {
                setIsLoading(true)
                setSelectedTag(e.target.value)
              }}
              aria-label="Filter review by tag"
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">{t('allTags')}</option>
              {tags.map((item) => (
                <option key={item.tag} value={item.tag}>
                  #{item.tag} ({item.count})
                </option>
              ))}
            </select>
          )}

          <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'flashcards', label: t('modeFlashcards') },
                { id: 'quiz', label: t('modeQuiz') },
                { id: 'dictation', label: t('modeDictation') },
              ] as { id: PracticeTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                  mode === tab.id
                    ? 'bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          {errorMessage}
        </div>
      )}

      {isLoading ? (
        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading review deck...
        </p>
      ) : mode === 'flashcards' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500 dark:text-slate-400">
            <span>
              {dueQueue.length > 0 && currentCard
                ? `Card ${cardIndex + 1} / ${dueQueue.length}`
                : `${sessionReviewed} reviewed`}
            </span>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={reverseCard}
                onChange={(e) => {
                  setReverseCard(e.target.checked)
                  setIsFlipped(false)
                }}
                className="rounded border-slate-300 text-blue-600 dark:border-slate-600 dark:bg-slate-800"
              />
              {t('showChineseFirst')}
            </label>
          </div>

          {dueQueue.length > 0 && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((cardIndex / dueQueue.length) * 100),
                  )}%`,
                }}
              />
            </div>
          )}

          {!currentCard ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {allWords.length === 0 ? t('noVocabYet') : t('allCaughtUp')}
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                {allWords.length === 0
                  ? t('emptyNotebook')
                  : sessionReviewed > 0
                    ? `${sessionReviewed} reviewed this session.`
                    : t('allCaughtUp')}
              </p>
              {allWords.length > 0 && (
                <button
                  type="button"
                  onClick={startPracticeAllFlashcards}
                  className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {t('practiceRandom')}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flashcard-perspective">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setIsFlipped((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setIsFlipped((prev) => !prev)
                  }}
                  className={`flashcard-inner min-h-72 w-full cursor-pointer select-none ${
                    isFlipped ? 'is-flipped' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="flashcard-face flex min-h-72 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      {reverseCard
                        ? 'Recall the English word'
                        : 'What does this mean?'}
                    </span>

                    <h2 className="mt-4 text-3xl font-bold text-slate-900 sm:text-4xl dark:text-slate-100">
                      {reverseCard
                        ? currentCard.translation
                        : currentCard.word}
                    </h2>

                    {!reverseCard && currentCard.phonetic && (
                      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                        {currentCard.phonetic}
                      </p>
                    )}

                    {!reverseCard && (
                      <div
                        className="mt-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <PronounceButton
                          text={currentCard.word}
                          language={currentCard.language}
                          audioUrl={currentCard.audio_url}
                          compact
                          onError={setErrorMessage}
                        />
                      </div>
                    )}

                    <p className="mt-6 text-xs text-slate-400 dark:text-slate-500">
                      {t('clickOrSpace')}
                    </p>
                  </div>

                  {/* Back */}
                  <div className="flashcard-face flashcard-back absolute inset-0 flex min-h-72 flex-col items-center justify-center rounded-2xl border border-blue-200 bg-blue-50/40 p-8 text-center shadow-sm dark:border-blue-900 dark:bg-slate-900">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {reverseCard
                        ? currentCard.word
                        : currentCard.translation}
                    </h2>

                    {currentCard.part_of_speech && (
                      <span className="mt-2 rounded-md bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {currentCard.part_of_speech}
                      </span>
                    )}

                    {reverseCard && currentCard.phonetic && (
                      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {currentCard.phonetic}
                      </p>
                    )}

                    {currentCard.example && (
                      <div className="mt-4 max-w-md rounded-xl bg-white/90 p-3.5 text-sm text-slate-700 dark:bg-slate-800/90 dark:text-slate-200">
                        <p>{currentCard.example}</p>
                        {currentCard.example_translation && (
                          <p className="mt-1 text-slate-500 dark:text-slate-400">
                            {currentCard.example_translation}
                          </p>
                        )}
                      </div>
                    )}

                    {currentCard.notes && (
                      <p className="mt-3 max-w-md text-xs text-blue-800 dark:text-blue-300">
                        Note: {currentCard.notes}
                      </p>
                    )}

                    <div
                      className="mt-4"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <PronounceButton
                        text={currentCard.word}
                        language={currentCard.language}
                        audioUrl={currentCard.audio_url}
                        compact
                        onError={setErrorMessage}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {isFlipped ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleRate(1)}
                    className="rounded-xl border border-red-200 bg-red-50 py-3 text-center transition hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950/60 dark:hover:bg-red-900/60"
                  >
                    <span className="block text-sm font-semibold text-red-700 dark:text-red-300">
                      {t('againLabel')}
                    </span>
                    <span className="text-xs text-red-600 dark:text-red-400">
                      {t('againSub')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleRate(3)}
                    className="rounded-xl border border-amber-200 bg-amber-50 py-3 text-center transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900 dark:bg-amber-950/60 dark:hover:bg-amber-900/60"
                  >
                    <span className="block text-sm font-semibold text-amber-800 dark:text-amber-300">
                      {t('hardLabel')}
                    </span>
                    <span className="text-xs text-amber-700 dark:text-amber-400">
                      {t('hardSub')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleRate(4)}
                    className="rounded-xl border border-blue-200 bg-blue-50 py-3 text-center transition hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900 dark:bg-blue-950/60 dark:hover:bg-blue-900/60"
                  >
                    <span className="block text-sm font-semibold text-blue-700 dark:text-blue-300">
                      {t('goodLabel')}
                    </span>
                    <span className="text-xs text-blue-600 dark:text-blue-400">
                      {t('goodSub')}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleRate(5)}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 py-3 text-center transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60"
                  >
                    <span className="block text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                      {t('easyLabel')}
                    </span>
                    <span className="text-xs text-emerald-600 dark:text-emerald-400">
                      {t('easySub')}
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsFlipped(true)}
                  className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  {t('showAnswer')}
                </button>
              )}
            </>
          )}
        </div>
      ) : mode === 'quiz' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-4 text-xs text-slate-500 dark:text-slate-400">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={reverseCard}
                onChange={(e) => setReverseCard(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 dark:border-slate-600 dark:bg-slate-800"
              />
              {t('showChineseFirst')}
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={syncSchedule}
                onChange={(e) => setSyncSchedule(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 dark:border-slate-600 dark:bg-slate-800"
              />
              {t('syncSm2')}
            </label>
          </div>

          {allWords.length < 4 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t('quizNeed4')}
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                ({allWords.length} / 4)
              </p>
            </div>
          ) : isQuizComplete ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {t('quizComplete')}
              </h2>
              <p className="mt-2 text-lg font-semibold text-blue-600 dark:text-blue-400">
                {quizScore} / {quizQuestions.length} (
                {Math.round((quizScore / quizQuestions.length) * 100)}%)
              </p>

              {quizWrongWords.length > 0 && (
                <div className="mx-auto mt-6 max-w-md rounded-xl border border-red-100 bg-red-50/50 p-4 text-left dark:border-red-900/60 dark:bg-red-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">
                    {t('wrongWordsTitle')} ({quizWrongWords.length})
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {quizWrongWords.map((w) => (
                      <li
                        key={w.id}
                        className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200"
                      >
                        <span className="font-semibold">{w.word}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {w.translation}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {quizWrongWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => restartQuiz(quizWrongWords)}
                    className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  >
                    {t('retryWrong')} ({quizWrongWords.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => restartQuiz()}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {t('startAnother')}
                </button>
              </div>
            </div>
          ) : currentQuiz ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {quizIndex + 1} / {quizQuestions.length}
                </span>
                <span>Score: {quizScore}</span>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="mt-1 text-3xl font-bold text-slate-900 dark:text-slate-100">
                    {reverseCard
                      ? currentQuiz.target.translation
                      : currentQuiz.target.word}
                  </h2>
                  {!reverseCard && currentQuiz.target.phonetic && (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {currentQuiz.target.phonetic}
                    </p>
                  )}
                </div>

                {!reverseCard && (
                  <PronounceButton
                    text={currentQuiz.target.word}
                    language={currentQuiz.target.language}
                    audioUrl={currentQuiz.target.audio_url}
                    compact
                    onError={setErrorMessage}
                  />
                )}
              </div>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {currentQuiz.options.map((opt, idx) => {
                  const answered = selectedOptionId !== null
                  const isSelected = selectedOptionId === opt.id
                  const isCorrect = opt.id === currentQuiz.target.id

                  let style =
                    'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-blue-600'
                  if (answered) {
                    if (isCorrect) {
                      style =
                        'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200'
                    } else if (isSelected) {
                      style =
                        'border-red-400 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200'
                    } else {
                      style =
                        'border-slate-100 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                    }
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={answered}
                      onClick={() => handleQuizAnswer(opt)}
                      className={`flex items-center gap-2.5 rounded-xl border p-4 text-left text-sm font-medium transition ${style}`}
                    >
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 text-xs text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                        {idx + 1}
                      </span>
                      <span>
                        {reverseCard ? opt.word : opt.translation}
                      </span>
                    </button>
                  )
                })}
              </div>

              {selectedOptionId !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOptionId(null)
                    setQuizIndex((idx) => idx + 1)
                  }}
                  className="mt-5 w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {quizIndex + 1 >= quizQuestions.length
                    ? t('viewResults')
                    : t('nextQuestion')}
                </button>
              )}
            </section>
          ) : null}
        </div>
      ) : (
        /* Spelling / Dictation Mode */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-4 text-xs text-slate-500 dark:text-slate-400">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={syncSchedule}
                onChange={(e) => setSyncSchedule(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 dark:border-slate-600 dark:bg-slate-800"
              />
              {t('syncSm2')}
            </label>
          </div>

          {allWords.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t('noVocabYet')}
              </h2>
            </div>
          ) : isDictComplete ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {t('dictationComplete')}
              </h2>
              <p className="mt-2 text-lg font-semibold text-blue-600 dark:text-blue-400">
                {dictScore} / {dictQueue.length} (
                {Math.round((dictScore / dictQueue.length) * 100)}%)
              </p>

              {dictWrongWords.length > 0 && (
                <div className="mx-auto mt-6 max-w-md rounded-xl border border-red-100 bg-red-50/50 p-4 text-left dark:border-red-900/60 dark:bg-red-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">
                    {t('wrongWordsTitle')} ({dictWrongWords.length})
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {dictWrongWords.map((w) => (
                      <li
                        key={w.id}
                        className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200"
                      >
                        <span className="font-semibold">{w.word}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {w.translation}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {dictWrongWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => restartDictation(dictWrongWords)}
                    className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  >
                    {t('retryWrong')} ({dictWrongWords.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => restartDictation()}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {t('startAnother')}
                </button>
              </div>
            </div>
          ) : currentDict ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {dictIndex + 1} / {dictQueue.length}
                </span>
                <span>Score: {dictScore}</span>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    {t('chineseMeaning')}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {currentDict.translation}
                  </h2>
                  {currentDict.part_of_speech && (
                    <span className="mt-1.5 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {currentDict.part_of_speech}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      playPronunciation(
                        currentDict.word,
                        currentDict.language,
                        currentDict.audio_url,
                        setErrorMessage,
                      )
                    }
                    className="rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                  >
                    🔊 Listen
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHint((prev) => !prev)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {t('showHint')}
                  </button>
                </div>
              </div>

              {showHint && (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 font-mono text-sm tracking-widest text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {getDictHint(currentDict.word)}
                </p>
              )}

              <form onSubmit={handleDictSubmit} className="mt-5 space-y-4">
                <input
                  type="text"
                  value={dictInput}
                  disabled={dictChecked !== null}
                  onChange={(e) => setDictInput(e.target.value)}
                  placeholder={t('typeEnglishWord')}
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-75 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-blue-900"
                />

                {dictChecked === 'correct' && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                    ✓ {t('correctFeedback')} — <strong>{currentDict.word}</strong>
                    {currentDict.phonetic ? ` (${currentDict.phonetic})` : ''}
                  </div>
                )}

                {dictChecked === 'wrong' && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
                    ✕ {t('incorrectFeedback')}{' '}
                    <strong className="underline">{currentDict.word}</strong>
                    {currentDict.phonetic ? ` (${currentDict.phonetic})` : ''}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={dictChecked === null && !dictInput.trim()}
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {dictChecked === null
                    ? t('checkAnswer')
                    : dictIndex + 1 >= dictQueue.length
                      ? t('viewResults')
                      : t('nextQuestion')}
                </button>
              </form>
            </section>
          ) : null}
        </div>
      )}
    </div>
  )
}
