import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../contexts/I18nContext.tsx'
import { ThemeProvider } from '../contexts/ThemeContext.tsx'
import { Navbar } from './Navbar.tsx'

describe('Navbar component', () => {
  it('renders all 4 tabs, due badge, and toggles locale and theme', () => {
    window.localStorage.setItem('lexiflow_locale', 'en')
    window.localStorage.setItem('lexiflow_theme', 'light')

    const onNavigate = vi.fn()
    const onRetryHealth = vi.fn()

    render(
      <ThemeProvider>
        <I18nProvider>
          <Navbar
            activePage="translate"
            onNavigate={onNavigate}
            backendConnected={true}
            dbConnected={true}
            backendMessage="API & Database connected"
            onRetryHealth={onRetryHealth}
            dueCount={7}
          />
        </I18nProvider>
      </ThemeProvider>,
    )

    expect(screen.getByText('Translate')).toBeInTheDocument()
    expect(screen.getByText('Notebook')).toBeInTheDocument()
    expect(screen.getByText('Review')).toBeInTheDocument()
    expect(screen.getByText('Stats')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Stats'))
    expect(onNavigate).toHaveBeenCalledWith('stats')

    // Toggle locale to Chinese
    const langButtons = screen.getAllByText('中文')
    fireEvent.click(langButtons[0])
    expect(screen.getByText('学习统计')).toBeInTheDocument()

    // Toggle dark theme
    const themeButtons = screen.getAllByLabelText('切换深色模式')
    fireEvent.click(themeButtons[0])
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })
})
