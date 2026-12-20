import { useCallback, useEffect, useState } from 'react'
import { EditWordModal } from '../components/EditWordModal.tsx'
import { ImportExportBar } from '../components/ImportExportBar.tsx'
import { WordCard } from '../components/WordCard.tsx'
import {
  deleteVocabulary,
  fetchVocabularyPage,
  fetchVocabularyStats,
  updateVocabulary,
  updateVocabularyStatus,
} from '../services/api.ts'
import type {
  SortOption,
  Vocabulary,
  VocabularyFilter,
  VocabularyStats,
  VocabularyUpdatePayload,
} from '../types/vocabulary.ts'

const PAGE_SIZE = 10

interface NotebookPageProps {
  onStatsUpdated: (stats: VocabularyStats) => void
  onStartReview: () => void
}

export function NotebookPage({
  onStatsUpdated,
  onStartReview,
}: NotebookPageProps) {
  const [items, setItems] = useState<Vocabulary[]>([])
  const [stats, setStats] = useState<VocabularyStats>({
    total: 0,
    unfamiliar: 0,
    mastered: 0,
    due_for_review: 0,
    reviewed_count: 0,
  })

  const [filter, setFilter] = useState<VocabularyFilter>('all')
  const [sort, setSort] = useState<SortOption>('newest')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalResults, setTotalResults] = useState(0)

  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const [editingItem, setEditingItem] = useState<Vocabulary | null>(null)
  const [isEditSaving, setIsEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  // Debounce search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput)
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setIsLoading(true)
        setErrorMessage('')

        const [pageData, statsData] = await Promise.all([
          fetchVocabularyPage({
            filter,
            query: debouncedQuery,
            sort,
            page,
            pageSize: PAGE_SIZE,
            signal,
          }),
          fetchVocabularyStats(signal),
        ])

        setItems(pageData.items)
        setTotalResults(pageData.total)
        setTotalPages(pageData.total_pages)
        if (pageData.page !== page) {
          setPage(pageData.page)
        }
        setStats(statsData)
        onStatsUpdated(statsData)
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Unable to load vocabulary. Please try again.',
        )
      } finally {
        setIsLoading(false)
      }
    },
    [filter, debouncedQuery, sort, page, onStatsUpdated],
  )

  useEffect(() => {
    const controller = new AbortController()
    void loadData(controller.signal)
    return () => controller.abort()
  }, [loadData])

  const handleToggleStatus = async (item: Vocabulary) => {
    const nextStatus = item.status === 'mastered' ? 'unfamiliar' : 'mastered'
    try {
      setBusyId(item.id)
      setErrorMessage('')
      await updateVocabularyStatus(item.id, nextStatus)
      await loadData()
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to update word status.',
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (item: Vocabulary) => {
    const confirmed = window.confirm(`Delete "${item.word}" from your notebook?`)
    if (!confirmed) {
      return
    }
    try {
      setBusyId(item.id)
      setErrorMessage('')
      await deleteVocabulary(item.id)
      await loadData()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to delete word.',
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveEdit = async (
    id: number,
    payload: VocabularyUpdatePayload,
  ) => {
    try {
      setIsEditSaving(true)
      setEditError('')
      await updateVocabulary(id, payload)
      setEditingItem(null)
      await loadData()
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : 'Failed to save changes.',
      )
    } finally {
      setIsEditSaving(false)
    }
  }

  const filterTabs: { id: VocabularyFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'unfamiliar', label: 'Unfamiliar' },
    { id: 'mastered', label: 'Mastered' },
    { id: 'due', label: 'Due Review' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            My Vocabulary
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search, edit, export, and track mastery across your saved words.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartReview}
          disabled={stats.total === 0}
          className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Review Due ({stats.due_for_review})
        </button>
      </div>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
          <p className="text-xs font-medium text-blue-600">Total Words</p>
          <p className="mt-1.5 text-2xl font-bold text-blue-800">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-4">
          <p className="text-xs font-medium text-amber-700">Unfamiliar</p>
          <p className="mt-1.5 text-2xl font-bold text-amber-800">
            {stats.unfamiliar}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-4">
          <p className="text-xs font-medium text-emerald-700">Mastered</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800">
            {stats.mastered}
          </p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
          <p className="text-xs font-medium text-indigo-700">Due Today</p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-800">
            {stats.due_for_review}
          </p>
        </div>
      </section>

      {/* Controls */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search word, meaning, example, or notes..."
            className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortOption)
              setPage(1)
            }}
            aria-label="Sort vocabulary"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            <option value="newest">Sort: Newest</option>
            <option value="oldest">Sort: Oldest</option>
            <option value="word_asc">Sort: A → Z</option>
            <option value="word_desc">Sort: Z → A</option>
            <option value="due">Sort: Due Soonest</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id)
                  setPage(1)
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  filter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <ImportExportBar onImported={() => loadData()} onError={setErrorMessage} />
        </div>
      </section>

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <p className="py-12 text-center text-sm text-slate-500">
          Loading vocabulary...
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <p className="text-sm font-medium text-slate-600">
            {debouncedQuery.trim()
              ? 'No vocabulary entries match your search.'
              : filter === 'all'
                ? 'Your notebook is empty. Translate and save your first word!'
                : `No ${filter} words found.`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <WordCard
              key={item.id}
              item={item}
              busy={busyId === item.id}
              onToggleStatus={(w) => void handleToggleStatus(w)}
              onEdit={(w) => {
                setEditError('')
                setEditingItem(w)
              }}
              onDelete={(w) => void handleDelete(w)}
              onSpeechError={setErrorMessage}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalResults > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
          <span className="text-slate-500">
            Showing page <strong>{page}</strong> of <strong>{totalPages}</strong>{' '}
            ({totalResults} total)
          </span>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isLoading}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || isLoading}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {editingItem && (
        <EditWordModal
          item={editingItem}
          isSaving={isEditSaving}
          error={editError}
          onSave={handleSaveEdit}
          onClose={() => setEditingItem(null)}
        />
      )}
    </div>
  )
}
