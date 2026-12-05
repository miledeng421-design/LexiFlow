
import { useCallback, useEffect, useState } from 'react'

type Vocabulary = {
  id: number
  word: string
  translation: string
  language: string
  status: 'unfamiliar' | 'mastered'
  part_of_speech: string | null
  example: string | null
  created_at: string
}

type VocabularyStats = {
  total: number
  unfamiliar: number
  mastered: number
}

type VocabularyFilter = 'all' | 'unfamiliar' | 'mastered'

type TranslationResult = {
  source_language: string
  original_text: string
  english_word: string
  translation: string
  part_of_speech: string | null
  phonetic: string | null
  example: string | null
  example_translation: string | null
  audio_url: string | null
}

const API_URL = 'http://127.0.0.1:8000'

function App() {
  const [backendMessage, setBackendMessage] = useState(
    'Connecting to backend...'
  )

  const [input, setInput] = useState('')
  const [activePage, setActivePage] = useState<'translate' | 'notebook'>(
    'translate'
  )

  const [translationResult, setTranslationResult] =
    useState<TranslationResult | null>(null)

  const [isTranslating, setIsTranslating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [alreadySaved, setAlreadySaved] = useState(false)

  const [vocabularies, setVocabularies] = useState<Vocabulary[]>([])
  const [filter, setFilter] = useState<VocabularyFilter>('all')

  const [stats, setStats] = useState<VocabularyStats>({
    total: 0,
    unfamiliar: 0,
    mastered: 0,
  })

  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  useEffect(() => {
    fetch(`${API_URL}/`)
      .then((response) => {
        if (!response.ok) {
          throw new Error('Backend connection failed.')
        }
        return response.json()
      })
      .then((data) => {
        setBackendMessage(data.message)
      })
      .catch(() => {
        setBackendMessage('Cannot connect to backend.')
      })
  }, [])

  const fetchVocabularies = useCallback(
    async (selectedFilter: VocabularyFilter) => {
      const query =
        selectedFilter === 'all' ? '' : `?status=${selectedFilter}`

      try {
        setIsLoading(true)
        setErrorMessage('')

        const response = await fetch(
          `${API_URL}/vocabulary/${query}`
        )

        if (!response.ok) {
          throw new Error('Failed to fetch vocabulary.')
        }

        const data: Vocabulary[] = await response.json()
        setVocabularies(data)
      } catch (error) {
        console.error('Error fetching vocabulary:', error)
        setErrorMessage('Unable to load vocabulary. Please try again.')
      } finally {
        setIsLoading(false)
      }
    },
    []
  )

  const fetchStats = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/vocabulary/stats`)

      if (!response.ok) {
        throw new Error('Failed to fetch statistics.')
      }

      const data: VocabularyStats = await response.json()
      setStats(data)
    } catch (error) {
      console.error('Error fetching statistics:', error)
      setErrorMessage('Unable to load vocabulary statistics.')
    }
  }, [])

  const refreshNotebook = useCallback(async () => {
    await Promise.all([
      fetchVocabularies(filter),
      fetchStats(),
    ])
  }, [filter, fetchVocabularies, fetchStats])

  useEffect(() => {
    if (activePage === 'notebook') {
      refreshNotebook()
    }
  }, [activePage, refreshNotebook])

  // Translate input using the backend API
  const handleTranslate = async () => {
    if (!input.trim()) {
      return
    }

    try {
      setIsTranslating(true)
      setErrorMessage('')
      setTranslationResult(null)
      setAlreadySaved(false)

      const response = await fetch(`${API_URL}/translate/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: input.trim(),
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => null)
        throw new Error(
          errorData?.detail || 'Translation failed. Please try again.'
        )
      }

      const data: TranslationResult = await response.json()
      setTranslationResult(data)

      // Check whether this word is already in the Notebook
      if (data.english_word?.trim()) {
        const vocabularyResponse = await fetch(
          `${API_URL}/vocabulary/`
        )

        if (vocabularyResponse.ok) {
          const savedWords: Vocabulary[] =
            await vocabularyResponse.json()

          const exists = savedWords.some(
            (item) =>
              item.word.trim().toLowerCase() ===
                data.english_word.trim().toLowerCase() &&
              item.language === 'English'
          )

          setAlreadySaved(exists)
        }
      }
    } catch (error) {
      console.error('Translation error:', error)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to translate. Please try again.'
      )
    } finally {
      setIsTranslating(false)
    }
  }

  // Save translated vocabulary
  const handleSaveVocabulary = async () => {
    if (!translationResult || alreadySaved) {
      return
    }

    try {
      setIsSaving(true)
      setErrorMessage('')

      const response = await fetch(`${API_URL}/vocabulary/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          word: translationResult.english_word,
          translation: translationResult.translation,
          language: 'English',
          part_of_speech: translationResult.part_of_speech,
          example: translationResult.example,
        }),
      })

      if (response.status === 409) {
        setAlreadySaved(true)
        return
      }

      if (!response.ok) {
        throw new Error('Failed to save vocabulary.')
      }

      setAlreadySaved(true)

      if (activePage === 'notebook') {
        await refreshNotebook()
      }
    } catch (error) {
      console.error('Save vocabulary error:', error)
      setErrorMessage('Unable to save this word. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  // Play English pronunciation
  const speakWord = (
    word: string,
    language: string,
    audioUrl?: string | null
  ) => {
    if (audioUrl) {
      const audio = new Audio(audioUrl)
      audio.play().catch(() => {
        speakWithBrowser(word, language)
      })
      return
    }

    speakWithBrowser(word, language)
  }

  const speakWithBrowser = (word: string, language: string) => {
    if (!('speechSynthesis' in window)) {
      setErrorMessage('Speech playback is not supported by this browser.')
      return
    }

    window.speechSynthesis.cancel()

    const utterance = new SpeechSynthesisUtterance(word)
    utterance.lang = language === 'Chinese' ? 'zh-CN' : 'en-US'
    utterance.rate = 0.9

    window.speechSynthesis.speak(utterance)
  }

  const handleStatusChange = async (item: Vocabulary) => {
    const newStatus =
      item.status === 'mastered' ? 'unfamiliar' : 'mastered'

    try {
      setUpdatingId(item.id)
      setErrorMessage('')

      const response = await fetch(
        `${API_URL}/vocabulary/${item.id}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: newStatus,
          }),
        }
      )

      if (!response.ok) {
        throw new Error('Failed to update vocabulary status.')
      }

      await refreshNotebook()
    } catch (error) {
      console.error('Error updating vocabulary:', error)
      setErrorMessage('Unable to update the word status. Please try again.')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleDelete = async (item: Vocabulary) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${item.word}"?`
    )

    if (!confirmed) {
      return
    }

    try {
      setDeletingId(item.id)
      setErrorMessage('')

      const response = await fetch(
        `${API_URL}/vocabulary/${item.id}`,
        {
          method: 'DELETE',
        }
      )

      if (!response.ok) {
        throw new Error('Failed to delete vocabulary.')
      }

      await refreshNotebook()
    } catch (error) {
      console.error('Error deleting vocabulary:', error)
      setErrorMessage('Unable to delete the word. Please try again.')
    } finally {
      setDeletingId(null)
    }
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)

    if (Number.isNaN(date.getTime())) {
      return 'Date unavailable'
    }

    return date.toLocaleDateString('en-MY', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">

      {/* Header */}
      <header className="border-b bg-white px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold text-blue-600">
            LexiFlow
          </h1>

          <nav className="flex gap-3">
            <button
              onClick={() => setActivePage('translate')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                activePage === 'translate'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Translate
            </button>

            <button
              onClick={() => setActivePage('notebook')}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                activePage === 'notebook'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Notebook
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12">

        {/* Translate Page */}
        {activePage === 'translate' && (
          <>
            <section className="mb-10">
              <h2 className="text-3xl font-bold">
                Welcome to LexiFlow
              </h2>

              <p className="mt-2 text-slate-500">
                Translate, learn and remember new words.
              </p>

              <p className="mt-2 text-sm text-green-600">
                Backend Status: {backendMessage}
              </p>
            </section>

            {/* Feature Cards */}
            <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-white p-5 shadow-sm">
                <h3 className="font-semibold">🌐 Translate</h3>
                <p className="mt-2 text-sm text-slate-500">
                  Translate English and Chinese words.
                </p>
              </div>

              <div className="rounded-xl bg-white p-5 shadow-sm">
                <h3 className="font-semibold">📖 Notebook</h3>
                <p className="mt-2 text-sm text-slate-500">
                  Save and manage your vocabulary.
                </p>
              </div>
            </section>

            {/* Translation Input */}
            <section className="rounded-2xl bg-white p-6 shadow-sm">
              <h2 className="mb-6 text-xl font-bold">
                Translation
              </h2>

              <textarea
                value={input}
                onChange={(event) => {
                  setInput(event.target.value)
                  setTranslationResult(null)
                  setAlreadySaved(false)
                  setErrorMessage('')
                }}
                placeholder="Enter an English or Chinese word..."
                className="min-h-40 w-full resize-y rounded-xl border border-slate-200 p-4 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              <button
                onClick={handleTranslate}
                disabled={!input.trim() || isTranslating}
                className="mt-5 w-full rounded-xl bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isTranslating ? 'Translating...' : 'Translate'}
              </button>

              {/* Error Message */}
              {errorMessage && (
                <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                  {errorMessage}
                </p>
              )}

              {/* Translation Result */}
              {translationResult && (
                <div className="mt-6 rounded-xl border border-slate-200 p-5">

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm text-slate-400">
                        English Word
                      </p>

                      <h3 className="mt-1 text-2xl font-bold">
                        {translationResult.english_word}
                      </h3>
                    </div>

                    <button
                      onClick={() =>
                        speakWord(
                          translationResult.english_word,
                          'English',
                          translationResult.audio_url
                        )
                      }
                      className="rounded-lg bg-blue-50 px-3 py-2 text-blue-700 hover:bg-blue-100"
                    >
                      🔊 Pronounce
                    </button>
                  </div>

                  {translationResult.phonetic && (
                    <p className="mt-2 text-sm text-slate-500">
                      {translationResult.phonetic}
                    </p>
                  )}

                  <div className="mt-5 border-t pt-4">
                    <p className="text-sm font-semibold text-slate-500">
                      Chinese Meaning
                    </p>

                    <p className="mt-2 text-lg">
                      {translationResult.translation}
                    </p>
                  </div>

                  <div className="mt-4">
                    <p className="text-sm font-semibold text-slate-500">
                      Part of Speech
                    </p>

                    <p className="mt-1">
                      {translationResult.part_of_speech || 'Not available'}
                    </p>
                  </div>

                  {translationResult.example && (
                    <div className="mt-5 rounded-lg bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Example Sentence
                      </p>

                      <p className="mt-2 text-sm">
                        {translationResult.example}
                      </p>

                      {translationResult.example_translation && (
                        <p className="mt-2 text-sm text-slate-500">
                          {translationResult.example_translation}
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    onClick={handleSaveVocabulary}
                    disabled={alreadySaved || isSaving}
                    className={`mt-5 w-full rounded-xl py-3 font-semibold transition ${
                      alreadySaved
                        ? 'cursor-not-allowed bg-green-100 text-green-700'
                        : 'bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50'
                    }`}
                  >
                    {alreadySaved
                      ? '✓ Already in Notebook'
                      : isSaving
                        ? 'Saving...'
                        : '+ Add to Notebook'}
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {/* Notebook Page */}
        {activePage === 'notebook' && (
          <section className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold">
              My Vocabulary
            </h2>

            {/* Statistics */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-blue-50 p-4">
                <p className="text-sm text-blue-600">Total Words</p>
                <p className="mt-2 text-2xl font-bold text-blue-700">
                  {stats.total}
                </p>
              </div>

              <div className="rounded-xl bg-orange-50 p-4">
                <p className="text-sm text-orange-600">Unfamiliar</p>
                <p className="mt-2 text-2xl font-bold text-orange-700">
                  {stats.unfamiliar}
                </p>
              </div>

              <div className="rounded-xl bg-green-50 p-4">
                <p className="text-sm text-green-600">Mastered</p>
                <p className="mt-2 text-2xl font-bold text-green-700">
                  {stats.mastered}
                </p>
              </div>
            </div>

            {/* Filters */}
            <div className="mt-5 flex flex-wrap gap-3">
              {(['all', 'unfamiliar', 'mastered'] as const).map(
                (option) => (
                  <button
                    key={option}
                    onClick={() => setFilter(option)}
                    className={`rounded-lg px-4 py-2 text-sm font-medium ${
                      filter === option
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {option === 'all'
                      ? 'All'
                      : option === 'unfamiliar'
                        ? 'Unfamiliar'
                        : 'Mastered'}
                  </button>
                )
              )}
            </div>

            {errorMessage && (
              <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                {errorMessage}
              </p>
            )}

            {/* Vocabulary List */}
            {isLoading ? (
              <p className="mt-6 text-center text-sm text-slate-500">
                Loading vocabulary...
              </p>
            ) : vocabularies.length === 0 ? (
              <p className="mt-6 text-center text-sm text-slate-500">
                {filter === 'all'
                  ? 'Your vocabulary notebook is empty.'
                  : `No ${filter} words found.`}
              </p>
            ) : (
              <div className="mt-5 space-y-4">
                {vocabularies.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-xl font-semibold">
                        {item.word}
                      </h3>

                      <button
                        onClick={() =>
                          speakWord(item.word, item.language)
                        }
                        className="rounded-lg bg-blue-50 px-3 py-2 text-blue-700 hover:bg-blue-100"
                      >
                        🔊 Pronounce
                      </button>
                    </div>

                    <p className="mt-2 text-slate-600">
                      {item.translation}
                    </p>

                    <p className="mt-2 text-sm text-slate-500">
                      Part of speech: {item.part_of_speech || 'Not available'}
                    </p>

                    <div className="mt-4 rounded-lg bg-slate-50 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Example Sentence
                      </p>

                      <p className="mt-2 text-sm text-slate-700">
                        {item.example || 'No example sentence available.'}
                      </p>
                    </div>

                    <p className="mt-3 text-xs text-slate-400">
                      Added on: {formatDate(item.created_at)}
                    </p>

                    <div className="mt-4">
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${
                          item.status === 'mastered'
                            ? 'bg-green-50 text-green-700'
                            : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        {item.status === 'mastered'
                          ? 'Mastered'
                          : 'Unfamiliar'}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        onClick={() => handleStatusChange(item)}
                        disabled={
                          updatingId === item.id ||
                          deletingId === item.id
                        }
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {updatingId === item.id
                          ? 'Updating...'
                          : item.status === 'mastered'
                            ? 'Mark as Unfamiliar'
                            : 'Mark as Mastered'}
                      </button>

                      <button
                        onClick={() => handleDelete(item)}
                        disabled={
                          deletingId === item.id ||
                          updatingId === item.id
                        }
                        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingId === item.id
                          ? 'Deleting...'
                          : 'Delete'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  )
}

export default App
