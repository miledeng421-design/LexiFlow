import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  exportVocabularyFile,
  importVocabularyCsv,
  importVocabularyJson,
} from '../services/api.ts'
import type { VocabularyImportResponse } from '../types/vocabulary.ts'
import { triggerFileDownload } from '../utils/format.ts'

interface ImportExportBarProps {
  onImported: () => Promise<void>
  onError: (message: string) => void
}

export function ImportExportBar({ onImported, onError }: ImportExportBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [importSummary, setImportSummary] =
    useState<VocabularyImportResponse | null>(null)

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      setBusy(true)
      onError('')
      const blob = await exportVocabularyFile(format)
      triggerFileDownload(blob, `lexiflow_vocabulary.${format}`)
    } catch (error) {
      onError(
        error instanceof Error ? error.message : 'Failed to export vocabulary.',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }

    try {
      setBusy(true)
      setImportSummary(null)
      onError('')
      const text = await file.text()
      const lower = file.name.toLowerCase()

      let result: VocabularyImportResponse
      if (lower.endsWith('.json')) {
        const parsed = JSON.parse(text)
        if (!Array.isArray(parsed)) {
          throw new Error('JSON file must contain an array of vocabulary items.')
        }
        result = await importVocabularyJson(parsed)
      } else if (lower.endsWith('.csv')) {
        result = await importVocabularyCsv(text)
      } else {
        throw new Error('Please choose a .csv or .json file.')
      }

      setImportSummary(result)
      if (result.imported > 0) {
        await onImported()
      }
    } catch (error) {
      onError(
        error instanceof Error ? error.message : 'Failed to import file.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleExport('csv')}
          disabled={busy}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Export CSV
        </button>

        <button
          type="button"
          onClick={() => handleExport('json')}
          disabled={busy}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Export JSON
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
          className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
        >
          {busy ? 'Working...' : 'Import CSV / JSON'}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {importSummary && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
          <div className="flex items-center justify-between gap-2">
            <span>
              Import complete: <strong>{importSummary.imported}</strong> added,{' '}
              <strong>{importSummary.skipped}</strong> skipped (duplicates)
              {importSummary.errors.length > 0 &&
                `, ${importSummary.errors.length} invalid row(s)`}
              .
            </span>
            <button
              type="button"
              onClick={() => setImportSummary(null)}
              className="text-emerald-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
          {importSummary.errors.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-amber-800">
              {importSummary.errors.slice(0, 5).map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
