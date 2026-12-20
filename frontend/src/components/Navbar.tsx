import { useI18n, useTheme } from '../contexts/appContexts.ts'
import type { ActivePage } from '../types/vocabulary.ts'

interface NavbarProps {
  activePage: ActivePage
  onNavigate: (page: ActivePage) => void
  backendConnected: boolean
  dbConnected: boolean
  backendMessage: string
  onRetryHealth: () => void
  dueCount: number
}

export function Navbar({
  activePage,
  onNavigate,
  backendConnected,
  dbConnected,
  backendMessage,
  onRetryHealth,
  dueCount,
}: NavbarProps) {
  const { locale, toggleLocale, t } = useI18n()
  const { theme, toggleTheme } = useTheme()

  const navItems: { id: ActivePage; label: string; badge?: number }[] = [
    { id: 'translate', label: t('navTranslate') },
    { id: 'notebook', label: t('navNotebook') },
    {
      id: 'review',
      label: t('navReview'),
      badge: dueCount > 0 ? dueCount : undefined,
    },
    { id: 'stats', label: t('navStats') },
  ]

  const healthOk = backendConnected && dbConnected
  const healthLabel = healthOk
    ? t('apiOnline')
    : backendConnected
      ? t('dbError')
      : t('apiOffline')

  const healthColor = healthOk
    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
    : backendConnected
      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
      : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'

  const dotColor = healthOk
    ? 'bg-emerald-500'
    : backendConnected
      ? 'bg-amber-500'
      : 'bg-red-500'

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('translate')}
            className="flex items-center gap-2 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
              L
            </span>
            <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Lexi<span className="text-blue-600 dark:text-blue-400">Flow</span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:hidden">
            <button
              type="button"
              onClick={toggleLocale}
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              {locale === 'zh' ? 'EN' : '中文'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark' ? t('switchToLight') : t('switchToDark')
              }
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
            <button
              type="button"
              onClick={onRetryHealth}
              title={backendMessage}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${healthColor}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
              {healthLabel}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <nav className="flex flex-1 gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 sm:flex-initial dark:bg-slate-800">
            {navItems.map((item) => {
              const active = activePage === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                        active
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          <div className="hidden items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={toggleLocale}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Switch UI language"
            >
              {locale === 'zh' ? 'EN' : '中文'}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark' ? t('switchToLight') : t('switchToDark')
              }
              title={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>

            <button
              type="button"
              onClick={onRetryHealth}
              title={backendMessage}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition hover:opacity-80 ${healthColor}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
              {healthLabel}
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}
