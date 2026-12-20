import type { Vocabulary } from '../types/vocabulary.ts'
import { formatDate, formatNextReview } from '../utils/format.ts'
import { PronounceButton } from './PronounceButton.tsx'

interface WordCardProps {
  item: Vocabulary
  busy: boolean
  onToggleStatus: (item: Vocabulary) => void
  onEdit: (item: Vocabulary) => void
  onDelete: (item: Vocabulary) => void
  onSpeechError: (message: string) => void
}

export function WordCard({
  item,
  busy,
  onToggleStatus,
  onEdit,
  onDelete,
  onSpeechError,
}: WordCardProps) {
  const reviewBadge = formatNextReview(item.next_review_at)

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-300">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-bold text-slate-900">{item.word}</h3>
            {item.part_of_speech && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {item.part_of_speech}
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                item.status === 'mastered'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {item.status === 'mastered' ? 'Mastered' : 'Unfamiliar'}
            </span>
          </div>

          {item.phonetic && (
            <p className="mt-1 text-sm text-slate-500">{item.phonetic}</p>
          )}
        </div>

        <PronounceButton
          text={item.word}
          language={item.language}
          audioUrl={item.audio_url}
          compact
          onError={onSpeechError}
        />
      </div>

      <p className="mt-3 text-base font-medium text-slate-700">
        {item.translation}
      </p>

      {(item.example || item.example_translation) && (
        <div className="mt-4 rounded-lg bg-slate-50 p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Example
          </p>
          {item.example && (
            <p className="mt-1.5 text-sm text-slate-700">{item.example}</p>
          )}
          {item.example_translation && (
            <p className="mt-1 text-sm text-slate-500">
              {item.example_translation}
            </p>
          )}
        </div>
      )}

      {item.notes && (
        <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/50 px-3.5 py-2.5 text-sm text-slate-700">
          <span className="font-semibold text-blue-700">Note: </span>
          {item.notes}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <span>Added {formatDate(item.created_at)}</span>
          <span>•</span>
          <span
            className={
              reviewBadge.isDue
                ? 'font-medium text-amber-600'
                : 'text-slate-500'
            }
          >
            Review: {reviewBadge.label}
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
              ? 'Mark Unfamiliar'
              : 'Mark Mastered'}
          </button>

          <button
            type="button"
            onClick={() => onEdit(item)}
            disabled={busy}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Edit
          </button>

          <button
            type="button"
            onClick={() => onDelete(item)}
            disabled={busy}
            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  )
}
