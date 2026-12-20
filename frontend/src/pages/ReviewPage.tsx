import { useCallback, useEffect, useState } from 'react'
import { PronounceButton } from '../components/PronounceButton.tsx'
import {
  fetchAllVocabularies,
  fetchDueVocabularies,
  reviewVocabulary,
} from '../services/api.ts'
import type { ReviewQuality, Vocabulary } from '../types/vocabulary.ts'

type ReviewMode = 'flashcards' | 'quiz'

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

function buildQuizQuestions(pool: Vocabulary[], maxCount = 10): QuizQuestion[] {
  if (pool.length < 4) {
    return []
  }
  const targets = shuffle(pool).slice(0, Math.min(maxCount, pool.length))
  return targets.map((target) => {
    const distractors = shuffle(pool.filter((w) => w.id !== target.id)).slice(
      0,
      3,
    )
    return {
      target,
      options: shuffle([target, ...distractors]),
    }
  })
}

export function ReviewPage({ onVocabularyChanged }: ReviewPageProps) {
  const [mode, setMode] = useState<ReviewMode>('flashcards')
  const [reverseCard, setReverseCard] = useState(false)

  // Flashcard state
  const [dueQueue, setDueQueue] = useState<Vocabulary[]>([])
  const [cardIndex, setCardIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sessionReviewed, setSessionReviewed] = useState(0)

  // Quiz state
  const [allWords, setAllWords] = useState<Vocabulary[]>([])
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([])
  const [quizIndex, setQuizIndex] = useState(0)
  const [selectedOptionId, setSelectedOptionId] = useState<number | null>(null)
  const [quizScore, setQuizScore] = useState(0)

  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const loadReviewData = useCallback(async (signal?: AbortSignal) => {
    try {
      setIsLoading(true)
      setErrorMessage('')
      const [due, all] = await Promise.all([
        fetchDueVocabularies(25, signal),
        fetchAllVocabularies(signal),
      ])
      setDueQueue(due)
      setCardIndex(0)
      setIsFlipped(false)
      setSessionReviewed(0)
      setAllWords(all)
      setQuizQuestions(buildQuizQuestions(all, 10))
      setQuizIndex(0)
      setSelectedOptionId(null)
      setQuizScore(0)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return
      }
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to load review session.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadReviewData(controller.signal)
    return () => controller.abort()
  }, [loadReviewData])

  const currentCard = dueQueue[cardIndex] ?? null

  const handleRate = useCallback(
    async (quality: ReviewQuality) => {
      if (!currentCard || isSubmitting) {
        return
      }
      try {
        setIsSubmitting(true)
        setErrorMessage('')
        await reviewVocabulary(currentCard.id, quality)
        setIsFlipped(false)
        setSessionReviewed((count) => count + 1)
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

  // Keyboard shortcuts for flashcard review
  useEffect(() => {
    if (mode !== 'flashcards' || !currentCard) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return
      }
      if (event.code === 'Space') {
        event.preventDefault()
        setIsFlipped((prev) => !prev)
      } else if (isFlipped && !isSubmitting) {
        if (event.key === '1') void handleRate(1)
        if (event.key === '2') void handleRate(3)
        if (event.key === '3') void handleRate(4)
        if (event.key === '4') void handleRate(5)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, currentCard, isFlipped, isSubmitting, handleRate])

  const currentQuiz = quizQuestions[quizIndex] ?? null
  const isQuizComplete =
    quizQuestions.length > 0 && quizIndex >= quizQuestions.length

  const startPracticeAllFlashcards = () => {
    if (allWords.length === 0) {
      return
    }
    setDueQueue(shuffle(allWords).slice(0, 20))
    setCardIndex(0)
    setIsFlipped(false)
    setSessionReviewed(0)
  }

  const restartQuiz = () => {
    setQuizQuestions(buildQuizQuestions(allWords, 10))
    setQuizIndex(0)
    setSelectedOptionId(null)
    setQuizScore(0)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Review & Practice
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Reinforce memory with SM-2 spaced repetition flashcards or a quick
            multiple-choice quiz.
          </p>
        </div>

        <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('flashcards')}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              mode === 'flashcards'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            SM-2 Flashcards
          </button>
          <button
            type="button"
            onClick={() => setMode('quiz')}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              mode === 'quiz'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Quick Quiz
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {isLoading ? (
        <p className="py-12 text-center text-sm text-slate-500">
          Loading review deck...
        </p>
      ) : mode === 'flashcards' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
            <span>
              {dueQueue.length > 0 && currentCard
                ? `Card ${cardIndex + 1} of ${dueQueue.length}`
                : `${sessionReviewed} reviewed this session`}
            </span>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={reverseCard}
                onChange={(e) => {
                  setReverseCard(e.target.checked)
                  setIsFlipped(false)
                }}
                className="rounded border-slate-300 text-blue-600"
              />
              Show Chinese prompt first
            </label>
          </div>

          {dueQueue.length > 0 && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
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
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
              <h2 className="text-xl font-bold text-slate-900">
                {allWords.length === 0
                  ? 'No vocabulary saved yet'
                  : 'All caught up! 🎉'}
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                {allWords.length === 0
                  ? 'Save a few words on the Translate tab to start reviewing.'
                  : sessionReviewed > 0
                    ? `You reviewed ${sessionReviewed} word(s) in this session.`
                    : 'No words are currently due for spaced repetition review.'}
              </p>
              {allWords.length > 0 && (
                <button
                  type="button"
                  onClick={startPracticeAllFlashcards}
                  className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Practice Random Words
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
                  <div className="flashcard-face flex min-h-72 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                      {reverseCard ? 'Recall the English word' : 'What does this mean?'}
                    </span>

                    <h2 className="mt-4 text-3xl font-bold text-slate-900 sm:text-4xl">
                      {reverseCard
                        ? currentCard.translation
                        : currentCard.word}
                    </h2>

                    {!reverseCard && currentCard.phonetic && (
                      <p className="mt-2 text-sm text-slate-500">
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

                    <p className="mt-6 text-xs text-slate-400">
                      Click card or press Space to reveal answer
                    </p>
                  </div>

                  {/* Back */}
                  <div className="flashcard-face flashcard-back absolute inset-0 flex min-h-72 flex-col items-center justify-center rounded-2xl border border-blue-200 bg-blue-50/40 p-8 text-center shadow-sm">
                    <h2 className="text-2xl font-bold text-slate-900">
                      {reverseCard
                        ? currentCard.word
                        : currentCard.translation}
                    </h2>

                    {currentCard.part_of_speech && (
                      <span className="mt-2 rounded-md bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        {currentCard.part_of_speech}
                      </span>
                    )}

                    {reverseCard && currentCard.phonetic && (
                      <p className="mt-1 text-sm text-slate-500">
                        {currentCard.phonetic}
                      </p>
                    )}

                    {currentCard.example && (
                      <div className="mt-4 max-w-md rounded-xl bg-white/90 p-3.5 text-sm text-slate-700">
                        <p>{currentCard.example}</p>
                        {currentCard.example_translation && (
                          <p className="mt-1 text-slate-500">
                            {currentCard.example_translation}
                          </p>
                        )}
                      </div>
                    )}

                    {currentCard.notes && (
                      <p className="mt-3 max-w-md text-xs text-blue-800">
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
                    className="rounded-xl border border-red-200 bg-red-50 py-3 text-center transition hover:bg-red-100 disabled:opacity-50"
                  >
                    <span className="block text-sm font-semibold text-red-700">
                      Again (1)
                    </span>
                    <span className="text-xs text-red-600">Reset · 1d</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleRate(3)}
                    className="rounded-xl border border-amber-200 bg-amber-50 py-3 text-center transition hover:bg-amber-100 disabled:opacity-50"
                  >
                    <span className="block text-sm font-semibold text-amber-800">
                      Hard (2)
                    </span>
                    <span className="text-xs text-amber-700">Short step</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleRate(4)}
                    className="rounded-xl border border-blue-200 bg-blue-50 py-3 text-center transition hover:bg-blue-100 disabled:opacity-50"
                  >
                    <span className="block text-sm font-semibold text-blue-700">
                      Good (3)
                    </span>
                    <span className="text-xs text-blue-600">Standard SM-2</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleRate(5)}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 py-3 text-center transition hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <span className="block text-sm font-semibold text-emerald-700">
                      Easy (4)
                    </span>
                    <span className="text-xs text-emerald-600">Longer gap</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsFlipped(true)}
                  className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  Show Answer
                </button>
              )}
            </>
          )}
        </div>
      ) : allWords.length < 4 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <h2 className="text-lg font-bold text-slate-900">
            Save at least 4 words to start a quiz
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            You currently have {allWords.length} word(s) saved. Multiple-choice
            questions need 4 options.
          </p>
        </div>
      ) : isQuizComplete ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <h2 className="text-2xl font-bold text-slate-900">
            Quiz Complete!
          </h2>
          <p className="mt-2 text-lg font-semibold text-blue-600">
            Score: {quizScore} / {quizQuestions.length} (
            {Math.round((quizScore / quizQuestions.length) * 100)}%)
          </p>
          <button
            type="button"
            onClick={restartQuiz}
            className="mt-6 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Start Another Quiz
          </button>
        </div>
      ) : currentQuiz ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Question {quizIndex + 1} of {quizQuestions.length}
            </span>
            <span>Score: {quizScore}</span>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Choose the correct Chinese meaning
              </p>
              <h2 className="mt-1 text-3xl font-bold text-slate-900">
                {currentQuiz.target.word}
              </h2>
              {currentQuiz.target.phonetic && (
                <p className="mt-1 text-sm text-slate-500">
                  {currentQuiz.target.phonetic}
                </p>
              )}
            </div>

            <PronounceButton
              text={currentQuiz.target.word}
              language={currentQuiz.target.language}
              audioUrl={currentQuiz.target.audio_url}
              compact
              onError={setErrorMessage}
            />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {currentQuiz.options.map((opt) => {
              const answered = selectedOptionId !== null
              const isSelected = selectedOptionId === opt.id
              const isCorrect = opt.id === currentQuiz.target.id

              let style =
                'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/50'
              if (answered) {
                if (isCorrect) {
                  style = 'border-emerald-400 bg-emerald-50 text-emerald-800'
                } else if (isSelected) {
                  style = 'border-red-400 bg-red-50 text-red-700'
                } else {
                  style = 'border-slate-100 bg-slate-50 text-slate-400'
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={answered}
                  onClick={() => {
                    setSelectedOptionId(opt.id)
                    if (opt.id === currentQuiz.target.id) {
                      setQuizScore((s) => s + 1)
                    }
                  }}
                  className={`rounded-xl border p-4 text-left text-sm font-medium transition ${style}`}
                >
                  {opt.translation}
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
                ? 'View Results'
                : 'Next Question'}
            </button>
          )}
        </section>
      ) : null}
    </div>
  )
}
