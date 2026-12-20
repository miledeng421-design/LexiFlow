import { useCallback, useEffect, useState } from 'react'
import { Navbar } from './components/Navbar.tsx'
import { NotebookPage } from './pages/NotebookPage.tsx'
import { ReviewPage } from './pages/ReviewPage.tsx'
import { StatsPage } from './pages/StatsPage.tsx'
import { TranslatePage } from './pages/TranslatePage.tsx'
import { checkBackendHealth, fetchVocabularyStats } from './services/api.ts'
import type { ActivePage, VocabularyStats } from './types/vocabulary.ts'

function App() {
  const [activePage, setActivePage] = useState<ActivePage>('translate')
  const [backendConnected, setBackendConnected] = useState(false)
  const [dbConnected, setDbConnected] = useState(false)
  const [backendMessage, setBackendMessage] = useState(
    'Connecting to backend...',
  )
  const [dueCount, setDueCount] = useState(0)

  const refreshDueCount = useCallback(async () => {
    try {
      const stats = await fetchVocabularyStats()
      setDueCount(stats.due_for_review)
    } catch {
      // Keep last known count silently when backend is unreachable
    }
  }, [])

  const runHealthCheck = useCallback(
    async (signal?: AbortSignal) => {
      const health = await checkBackendHealth(signal)
      if (signal?.aborted) {
        return
      }
      setBackendConnected(health.connected)
      setDbConnected(health.dbConnected)
      setBackendMessage(health.message)
      if (health.connected && health.dbConnected) {
        await refreshDueCount()
      }
    },
    [refreshDueCount],
  )

  const handleStatsUpdated = useCallback((stats: VocabularyStats) => {
    setDueCount(stats.due_for_review)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    void checkBackendHealth(controller.signal).then((health) => {
      if (!active) return
      setBackendConnected(health.connected)
      setDbConnected(health.dbConnected)
      setBackendMessage(health.message)
      if (health.connected && health.dbConnected) {
        void refreshDueCount()
      }
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [refreshDueCount])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Navbar
        activePage={activePage}
        onNavigate={setActivePage}
        backendConnected={backendConnected}
        dbConnected={dbConnected}
        backendMessage={backendMessage}
        onRetryHealth={() => void runHealthCheck()}
        dueCount={dueCount}
      />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        {activePage === 'translate' && (
          <TranslatePage onVocabularyChanged={() => void refreshDueCount()} />
        )}

        {activePage === 'notebook' && (
          <NotebookPage
            onStatsUpdated={handleStatsUpdated}
            onStartReview={() => setActivePage('review')}
          />
        )}

        {activePage === 'review' && (
          <ReviewPage onVocabularyChanged={() => void refreshDueCount()} />
        )}

        {activePage === 'stats' && (
          <StatsPage onStartReview={() => setActivePage('review')} />
        )}
      </main>
    </div>
  )
}

export default App
