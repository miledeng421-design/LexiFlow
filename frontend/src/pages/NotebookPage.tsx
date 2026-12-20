import { useCallback, useEffect, useState } from 'react'
import { AddWordModal } from '../components/AddWordModal.tsx'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { EditWordModal } from '../components/EditWordModal.tsx'
import { ImportExportBar } from '../components/ImportExportBar.tsx'
import { WordCard } from '../components/WordCard.tsx'
import { useI18n, useToast } from '../contexts/appContexts.ts'
import {
  batchUpdateVocabularies,
  createVocabulary,
  deleteVocabulary,
  fetchVocabularyPage,
  fetchVocabularyStats,
  fetchVocabularyTags,
  updateVocabulary,
  updateVocabularyStatus,
} from '../services/api.ts'
import type {
  SortOption,
  TagCountItem,
  Vocabulary,
  VocabularyCreatePayload,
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
  const { t } = useI18n()
  const { showToast } = useToast()

  const [items, setItems] = useState<Vocabulary[]>([])
  const [tags, setTags] = useState<TagCountItem[]>([])
  const [stats, setStats] = useState<VocabularyStats>({
    total: 0,
    unfamiliar: 0,
    mastered: 0,
    due_for_review: 0,
    reviewed_count: 0,
  })

  const [filter, setFilter] = useState<VocabularyFilter>('all')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [sort, setSort] = useState<SortOption>('newest')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalResults, setTotalResults] = useState(0)
  const [reloadToken, setReloadToken] = useState(0)

  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  // Selection & batch state
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchTagInput, setBatchTagInput] = useState('')
  const [showBatchTagInput, setShowBatchTagInput] = useState(false)

  // Modals
  const [showAddModal, setShowAddModal] = useState(false)
  const [isAddSaving, setIsAddSaving] = useState(false)
  const [addError, setAddError] = useState('')

  const [editingItem, setEditingItem] = useState<Vocabulary | null>(null)
  const [isEditSaving, setIsEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  const [pendingDelete, setPendingDelete] = useState<
    { type: 'single'; item: Vocabulary } | { type: 'batch'; ids: number[] } | null
  >(null)

  // Debounce search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput)
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Fetch data cleanly inside effect without synchronous setState
  useEffect(() => {
    const controller = new AbortController()
    let active = true

    Promise.all([
      fetchVocabularyPage({
        filter,
        query: debouncedQuery,
        tag: selectedTag,
        sort,
        page,
        pageSize: PAGE_SIZE,
        signal: controller.signal,
      }),
      fetchVocabularyStats(controller.signal),
      fetchVocabularyTags(controller.signal),
    ])
      .then(([pageData, statsData, tagsData]) => {
        if (!active) return
        setItems(pageData.items)
        setTotalResults(pageData.total)
        setTotalPages(pageData.total_pages)
        if (pageData.page !== page) {
          setPage(pageData.page)
        }
        setStats(statsData)
        setTags(tagsData)
        onStatsUpdated(statsData)
        setErrorMessage('')
        setSelectedIds([])
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Unable to load vocabulary. Please try again.',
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
  }, [filter, debouncedQuery, selectedTag, sort, page, reloadToken, onStatsUpdated])

  const triggerReload = useCallback(async () => {
    setIsLoading(true)
    setReloadToken((n) => n + 1)
  }, [])

  const handleToggleStatus = async (item: Vocabulary) => {
    const nextStatus = item.status === 'mastered' ? 'unfamiliar' : 'mastered'
    try {
      setBusyId(item.id)
      setErrorMessage('')
      await updateVocabularyStatus(item.id, nextStatus)
      showToast(
        nextStatus === 'mastered' ? t('markMastered') : t('markUnfamiliar'),
        'success',
      )
      await triggerReload()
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

  const executeConfirmDelete = async () => {
    if (!pendingDelete) return
    const target = pendingDelete
    setPendingDelete(null)

    if (target.type === 'single') {
      try {
        setBusyId(target.item.id)
        setErrorMessage('')
        await deleteVocabulary(target.item.id)
        showToast(`Deleted "${target.item.word}"`, 'info')
        await triggerReload()
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Unable to delete word.',
        )
      } finally {
        setBusyId(null)
      }
    } else {
      try {
        setBatchBusy(true)
        setErrorMessage('')
        const res = await batchUpdateVocabularies(target.ids, 'delete')
        showToast(`Deleted ${res.affected} item(s)`, 'info')
        await triggerReload()
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Batch delete failed.',
        )
      } finally {
        setBatchBusy(false)
      }
    }
  }

  const handleCreateWord = async (payload: VocabularyCreatePayload) => {
    try {
      setIsAddSaving(true)
      setAddError('')
      await createVocabulary(payload)
      setShowAddModal(false)
      showToast(t('savedToNotebook'), 'success')
      await triggerReload()
    } catch (error) {
      setAddError(
        error instanceof Error ? error.message : 'Failed to create vocabulary.',
      )
    } finally {
      setIsAddSaving(false)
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
      showToast(t('saveChanges'), 'success')
      await triggerReload()
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : 'Failed to save changes.',
      )
    } finally {
      setIsEditSaving(false)
    }
  }

  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const allOnPageSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id))

  const handleToggleSelectAllPage = () => {
    if (allOnPageSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(items.map((item) => item.id))
    }
  }

  const runBatchAction = async (
    action: 'mark_mastered' | 'mark_unfamiliar' | 'add_tag',
    tag?: string,
  ) => {
    if (selectedIds.length === 0) return
    try {
      setBatchBusy(true)
      setErrorMessage('')
      const res = await batchUpdateVocabularies(selectedIds, action, tag)
      showToast(`Updated ${res.affected} word(s)`, 'success')
      setBatchTagInput('')
      setShowBatchTagInput(false)
      await triggerReload()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Batch update failed.',
      )
    } finally {
      setBatchBusy(false)
    }
  }

  const filterTabs: { id: VocabularyFilter; label: string }[] = [
    { id: 'all', label: t('filterAll') },
    { id: 'unfamiliar', label: t('filterUnfamiliar') },
    { id: 'mastered', label: t('filterMastered') },
    { id: 'due', label: t('filterDue') },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('notebookTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('notebookSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setAddError('')
              setShowAddModal(true)
            }}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t('addWord')}
          </button>

          <button
            type="button"
            onClick={onStartReview}
            disabled={stats.total === 0}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t('reviewDue')} ({stats.due_for_review})
          </button>
        </div>
      </div>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/40">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            {t('totalWords')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-blue-800 dark:text-blue-200">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/40">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {t('unfamiliar')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-amber-800 dark:text-amber-200">
            {stats.unfamiliar}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/40">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {t('mastered')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800 dark:text-emerald-200">
            {stats.mastered}
          </p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/40">
          <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
            {t('dueToday')}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-800 dark:text-indigo-200">
            {stats.due_for_review}
          </p>
        </div>
      </section>

      {/* Controls */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-blue-900"
          />

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortOption)
              setPage(1)
            }}
            aria-label="Sort vocabulary"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:ring-blue-900"
          >
            <option value="newest">{t('sortNewest')}</option>
            <option value="oldest">{t('sortOldest')}</option>
            <option value="word_asc">{t('sortAZ')}</option>
            <option value="word_desc">{t('sortZA')}</option>
            <option value="due">{t('sortDue')}</option>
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
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <ImportExportBar
            onImported={triggerReload}
            onError={setErrorMessage}
          />
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setSelectedTag(null)
                setPage(1)
              }}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                selectedTag === null
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {t('allTags')}
            </button>
            {tags.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => {
                  setSelectedTag((prev) =>
                    prev === item.tag ? null : item.tag,
                  )
                  setPage(1)
                }}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  selectedTag === item.tag
                    ? 'bg-indigo-600 text-white'
                    : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60'
                }`}
              >
                #{item.tag} ({item.count})
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Batch Action Bar */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={allOnPageSelected}
              onChange={handleToggleSelectAllPage}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 dark:border-slate-600 dark:bg-slate-800"
            />
            {t('selectAllPage')}
            {selectedIds.length > 0 && (
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                {selectedIds.length} {t('selectedCount')}
              </span>
            )}
          </label>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void runBatchAction('mark_mastered')}
                className="rounded-lg bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {t('markMastered')}
              </button>
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void runBatchAction('mark_unfamiliar')}
                className="rounded-lg bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {t('markUnfamiliar')}
              </button>

              {showBatchTagInput ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (batchTagInput.trim()) {
                      void runBatchAction('add_tag', batchTagInput.trim())
                    }
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={batchTagInput}
                    onChange={(e) => setBatchTagInput(e.target.value)}
                    placeholder="tag..."
                    className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={batchBusy || !batchTagInput.trim()}
                    className="rounded-lg bg-indigo-600 px-2 py-1 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    OK
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => setShowBatchTagInput(true)}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  {t('addTagAction')}
                </button>
              )}

              <button
                type="button"
                disabled={batchBusy}
                onClick={() =>
                  setPendingDelete({ type: 'batch', ids: [...selectedIds] })
                }
                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-red-600 hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950/60 dark:text-red-400"
              >
                {t('deleteSelected')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedIds([])
                  setShowBatchTagInput(false)
                }}
                className="px-1.5 py-1 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {t('clearSelection')}
              </button>
            </div>
          )}
        </div>
      )}

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          {errorMessage}
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          {t('loadingVocabulary')}
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {debouncedQuery.trim() || selectedTag || filter !== 'all'
              ? t('noSearchMatches')
              : t('emptyNotebook')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <WordCard
              key={item.id}
              item={item}
              busy={busyId === item.id}
              selected={selectedIds.includes(item.id)}
              onToggleSelect={handleToggleSelect}
              onTagClick={(tag) => {
                setSelectedTag(tag)
                setPage(1)
              }}
              onToggleStatus={(w) => void handleToggleStatus(w)}
              onEdit={(w) => {
                setEditError('')
                setEditingItem(w)
              }}
              onDelete={(w) => setPendingDelete({ type: 'single', item: w })}
              onSpeechError={setErrorMessage}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalResults > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
          <span className="text-slate-500 dark:text-slate-400">
            {page} / {totalPages} ({totalResults})
          </span>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isLoading}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t('previous')}
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || isLoading}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t('next')}
            </button>
          </div>
        </div>
      )}

      {showAddModal && (
        <AddWordModal
          isSaving={isAddSaving}
          error={addError}
          onCreate={handleCreateWord}
          onClose={() => setShowAddModal(false)}
        />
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

      {pendingDelete && (
        <ConfirmDialog
          title={t('confirmDeleteTitle')}
          message={
            pendingDelete.type === 'single'
              ? `${t('confirmDeleteOne')} ("${pendingDelete.item.word}")`
              : `${t('confirmDeleteBatch')} (${pendingDelete.ids.length})`
          }
          confirmLabel={t('confirm')}
          cancelLabel={t('cancel')}
          onConfirm={() => void executeConfirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  )
}
