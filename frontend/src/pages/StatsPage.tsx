import { useEffect, useState } from 'react'
import { useI18n } from '../contexts/appContexts.ts'
import { fetchVocabularyAnalytics } from '../services/api.ts'
import type { VocabularyAnalytics } from '../types/vocabulary.ts'

interface StatsPageProps {
  onStartReview: () => void
}

export function StatsPage({ onStartReview }: StatsPageProps) {
  const { t } = useI18n()
  const [days, setDays] = useState<7 | 14 | 30>(14)
  const [data, setData] = useState<VocabularyAnalytics | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    fetchVocabularyAnalytics(days, controller.signal)
      .then((res) => {
        if (!active) return
        setData(res)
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
            : 'Unable to load learning analytics.',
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
  }, [days])

  const maxDailyReviews = data
    ? Math.max(1, ...data.daily_activity.map((item) => item.reviews))
    : 1

  const masteryPercent =
    data && data.total_words > 0
      ? Math.round((data.mastered_words / data.total_words) * 100)
      : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('statsTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('statsSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onStartReview}
          className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          {t('reviewDue')} ({data?.due_words ?? 0})
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          {errorMessage}
        </div>
      )}

      {isLoading && !data ? (
        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading analytics...
        </p>
      ) : data ? (
        <>
          {/* KPI Cards */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/40">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                🔥 {t('currentStreak')}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-amber-900 dark:text-amber-200">
                {data.current_streak}{' '}
                <span className="text-sm font-normal">{t('daysUnit')}</span>
              </p>
            </div>

            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/40">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                🏆 {t('longestStreak')}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-indigo-900 dark:text-indigo-200">
                {data.longest_streak}{' '}
                <span className="text-sm font-normal">{t('daysUnit')}</span>
              </p>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/40">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                📅 {t('todayReviews')}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-blue-900 dark:text-blue-200">
                {data.today_reviews}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/40">
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                🎯 {t('accuracyRate')}
              </p>
              <p className="mt-1.5 text-2xl font-bold text-emerald-900 dark:text-emerald-200">
                {data.accuracy_rate}%
              </p>
            </div>
          </section>

          {/* Activity Chart */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t('activityChartTitle')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('totalReviewsLabel')}: {data.total_reviews}
                </p>
              </div>

              <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                {([7, 14, 30] as const).map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => {
                      setIsLoading(true)
                      setDays(range)
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      days === range
                        ? 'bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {range}d
                  </button>
                ))}
              </div>
            </div>

            {data.total_reviews === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('noActivityYet')}
              </p>
            ) : (
              <div className="mt-6 flex h-44 items-end gap-1.5 sm:gap-2">
                {data.daily_activity.map((item) => {
                  const totalHeight = Math.max(
                    item.reviews > 0 ? 8 : 3,
                    Math.round((item.reviews / maxDailyReviews) * 100),
                  )
                  const correctRatio =
                    item.reviews > 0
                      ? Math.round((item.correct / item.reviews) * 100)
                      : 0
                  const shortLabel = item.date.slice(5)

                  return (
                    <div
                      key={item.date}
                      className="group flex flex-1 flex-col items-center gap-1.5"
                      title={`${item.date}: ${item.reviews} reviews (${item.correct} correct)`}
                    >
                      <span className="text-[10px] font-medium text-slate-400 opacity-0 transition group-hover:opacity-100 dark:text-slate-400">
                        {item.reviews}
                      </span>
                      <div className="flex h-32 w-full items-end justify-center">
                        <div
                          className={`relative w-full max-w-8 overflow-hidden rounded-t-md transition-all ${
                            item.reviews > 0
                              ? 'bg-blue-200 dark:bg-blue-900/70'
                              : 'bg-slate-100 dark:bg-slate-800'
                          }`}
                          style={{ height: `${totalHeight}%` }}
                        >
                          {item.reviews > 0 && (
                            <div
                              className="absolute right-0 bottom-0 left-0 bg-blue-600 dark:bg-blue-500"
                              style={{ height: `${correctRatio}%` }}
                            />
                          )}
                        </div>
                      </div>
                      <span className="truncate text-[10px] text-slate-400 dark:text-slate-500">
                        {days <= 14 ? shortLabel : shortLabel.slice(3)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Mastery & Top Tags */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t('masteryProgress')}
              </h2>

              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                  {masteryPercent}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {data.mastered_words} / {data.total_words} {t('mastered')}
                </span>
              </div>

              <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${masteryPercent}%` }}
                />
              </div>

              <div className="mt-4 flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {t('unfamiliar')}: {data.unfamiliar_words}
                </span>
                <span>
                  {t('dueToday')}: {data.due_words}
                </span>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t('topTags')}
              </h2>

              {data.top_tags.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                  {t('noTagsYet')}
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {data.top_tags.map((tagItem) => {
                    const width = Math.max(
                      12,
                      Math.round(
                        (tagItem.count / Math.max(1, data.top_tags[0].count)) *
                          100,
                      ),
                    )
                    return (
                      <div key={tagItem.tag} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-indigo-700 dark:text-indigo-300">
                            #{tagItem.tag}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {tagItem.count}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-indigo-500"
                            style={{ width: `${width}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  )
}
