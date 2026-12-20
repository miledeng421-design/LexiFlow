import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useI18n } from '../contexts/appContexts.ts'
import type {
  Vocabulary,
  VocabularyStatus,
  VocabularyUpdatePayload,
} from '../types/vocabulary.ts'
import { parseTagsInput } from '../utils/format.ts'

interface EditWordModalProps {
  item: Vocabulary
  isSaving: boolean
  error: string
  onSave: (id: number, payload: VocabularyUpdatePayload) => Promise<void>
  onClose: () => void
}

export function EditWordModal({
  item,
  isSaving,
  error,
  onSave,
  onClose,
}: EditWordModalProps) {
  const { t } = useI18n()
  const [word, setWord] = useState(item.word)
  const [translation, setTranslation] = useState(item.translation)
  const [partOfSpeech, setPartOfSpeech] = useState(item.part_of_speech || '')
  const [phonetic, setPhonetic] = useState(item.phonetic || '')
  const [example, setExample] = useState(item.example || '')
  const [exampleTranslation, setExampleTranslation] = useState(
    item.example_translation || '',
  )
  const [notes, setNotes] = useState(item.notes || '')
  const [tagsInput, setTagsInput] = useState((item.tags || []).join(', '))
  const [status, setStatus] = useState<VocabularyStatus>(item.status)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isSaving, onClose])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!word.trim() || !translation.trim()) {
      return
    }
    await onSave(item.id, {
      word: word.trim(),
      translation: translation.trim(),
      part_of_speech: partOfSpeech.trim() || null,
      phonetic: phonetic.trim() || null,
      example: example.trim() || null,
      example_translation: exampleTranslation.trim() || null,
      notes: notes.trim() || null,
      tags: parseTagsInput(tagsInput),
      status,
    })
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-blue-900'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-word-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 dark:border-slate-800">
          <h3
            id="edit-word-title"
            className="text-lg font-bold text-slate-900 dark:text-slate-100"
          >
            {t('editWordTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('wordLabel')}
              </label>
              <input
                type="text"
                value={word}
                maxLength={100}
                required
                onChange={(e) => setWord(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VocabularyStatus)}
                className={inputClass}
              >
                <option value="unfamiliar">{t('unfamiliar')}</option>
                <option value="mastered">{t('mastered')}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('translationLabel')}
            </label>
            <input
              type="text"
              value={translation}
              maxLength={255}
              required
              onChange={(e) => setTranslation(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('posLabel')}
              </label>
              <input
                type="text"
                value={partOfSpeech}
                maxLength={50}
                onChange={(e) => setPartOfSpeech(e.target.value)}
                placeholder="noun, verb, adjective..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('phoneticLabel')}
              </label>
              <input
                type="text"
                value={phonetic}
                maxLength={100}
                onChange={(e) => setPhonetic(e.target.value)}
                placeholder="/rɪˈzɪliənt/"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('tagsLabel')}
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder={t('tagsPlaceholder')}
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('exampleLabel')}
            </label>
            <textarea
              value={example}
              rows={2}
              onChange={(e) => setExample(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('exampleTranslationLabel')}
            </label>
            <textarea
              value={exampleTranslation}
              rows={2}
              onChange={(e) => setExampleTranslation(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('notesLabel')}
            </label>
            <textarea
              value={notes}
              rows={2}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Memory tips, collocations, or context..."
              className={inputClass}
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSaving || !word.trim() || !translation.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? t('saving') : t('saveChanges')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
