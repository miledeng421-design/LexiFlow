import { useI18n } from '../contexts/appContexts.ts'
import type { Vocabulary } from '../types/vocabulary.ts'
import { formatDate, formatNextReview } from '../utils/format.ts'
import { PronounceButton } from './PronounceButton.tsx'

interface WordCardProps {
  item: Vocabulary
  busy: boolean
  selected: boolean
  onToggleSelect: (id: number) => void
  onTagClick?: (tag: string) => void
  onToggleStatus: (item: Vocabulary) => void
  onEdit: (item: Vocabulary) => void
  onDelete: (item: Vocabulary) => void
  onSpeechError: (message: string) => void
}

export function WordCard({
  item,
  busy,
  selected,
  onToggleSelect,
  onTagClick,
  onToggleStatus,
  onEdit,
  onDelete,
  onSpeechError,
}: WordCardProps) {
  const { t } = useI18n()
  const reviewBadge = formatNextReview(item.next_review_at)

  return (
    <article
      className={`rounded-xl border bg-white p-5 transition dark:bg-slate-900 ${
        selected
          ? 'border-blue-400 ring-2 ring-blue-100 dark:border-blue-500 dark:ring-blue-950'
          : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(item.id)}
            aria-label={`Select ${item.word}`}
            className="mt-1.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
          />

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {item.word}
              </h3>
              {item.part_of_speech && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {item.part_of_speech}
                </span>
              )}
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  item.status === 'mastered'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {item.status === 'mastered' ? t('mastered') : t('unfamiliar')}
              </span>
            </div>

            {item.phonetic && (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {item.phonetic}
              </p>
            )}
          </div>
        </div>

        <PronounceButton
          text={item.word}
          language={item.language}
          audioUrl={item.audio_url}
          compact
          onError={onSpeechError}
        />
      </div>

      <p className="mt-3 pl-7 text-base font-medium text-slate-700 dark:text-slate-200">
        {item.translation}
      </p>

      {item.tags && item.tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5 pl-7">
          {item.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTagClick?.(tag)}
              className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {(item.example || item.example_translation) && (
        <div className="mt-4 ml-7 rounded-lg bg-slate-50 p-3.5 dark:bg-slate-800/70">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            {t('exampleSentence')}
          </p>
          {item.example && (
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200">
              {item.example}
            </p>
          )}
          {item.example_translation && (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {item.example_translation}
            </p>
          )}
        </div>
      )}

      {item.notes && (
        <div className="mt-3 ml-7 rounded-lg border border-blue-100 bg-blue-50/50 px-3.5 py-2.5 text-sm text-slate-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-slate-200">
          <span className="font-semibold text-blue-700 dark:text-blue-400">
            Note:{' '}
          </span>
          {item.notes}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 pl-7 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
          <span>{formatDate(item.created_at)}</span>
          <span>•</span>
          <span
            className={
              reviewBadge.isDue
                ? 'font-medium text-amber-600 dark:text-amber-400'
                : 'text-slate-500 dark:text-slate-400'
            }
          >
            {reviewBadge.label}
          </span>
          {item.review_count > 0 && (
            <>
              <span>•</span>
              <span>Streak {item.review_count}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onToggleStatus(item)}
            disabled={busy}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {item.status === 'mastered'
              ? t('markUnfamiliar')
              : t('markMastered')}
          </button>

          <button
            type="button"
            onClick={() => onEdit(item)}
            disabled={busy}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t('edit')}
          </button>

          <button
            type="button"
            onClick={() => onDelete(item)}
            disabled={busy}
            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/60"
          >
            {t('delete')}
          </button>
        </div>
      </div>
    </article>
  )
}
