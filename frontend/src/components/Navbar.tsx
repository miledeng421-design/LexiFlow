import type { ActivePage } from '../types/vocabulary.ts'

interface NavbarProps {
  activePage: ActivePage
  onNavigate: (page: ActivePage) => void
  backendConnected: boolean
  backendMessage: string
  dueCount: number
}

export function Navbar({
  activePage,
  onNavigate,
  backendConnected,
  backendMessage,
  dueCount,
}: NavbarProps) {
  const navItems: { id: ActivePage; label: string; badge?: number }[] = [
    { id: 'translate', label: 'Translate' },
    { id: 'notebook', label: 'Notebook' },
    { id: 'review', label: 'Review', badge: dueCount > 0 ? dueCount : undefined },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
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
            <span className="text-xl font-bold tracking-tight text-slate-900">
              Lexi<span className="text-blue-600">Flow</span>
            </span>
          </button>

          <span
            title={backendMessage}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:hidden ${
              backendConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-red-50 text-red-700'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendConnected ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            {backendConnected ? 'API Online' : 'Offline'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <nav className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
            {navItems.map((item) => {
              const active = activePage === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-white text-blue-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                        active
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          <span
            title={backendMessage}
            className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${
              backendConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-red-50 text-red-700'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendConnected ? 'bg-emerald-500' : 'bg-red-500'
              }`}
            />
            {backendConnected ? 'API Online' : 'Offline'}
          </span>
        </div>
      </div>
    </header>
  )
}
