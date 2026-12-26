import { lazy, Suspense, useEffect, useState } from 'react'
import { HashRouter, Routes, Route, NavLink, Link } from 'react-router-dom'
const query = new URLSearchParams(location.search)
const course = query.get('course') === 'analytics-101'
query.delete('course')
const Lab = lazy(() => import('./course/Lab.jsx'))
const Calculator = lazy(() => import('./pages/Calculator.jsx'))

// Markdown stack (~50 KB gzip) only loads when the user opens /methodology.
const Methodology = lazy(() => import('./pages/Methodology.jsx'))

const REPO_URL = 'https://github.com/cosmiksoul/retention-calculator'
const THEME_KEY = course ? 'a101-theme' : 'rcl_theme'

// Reads the theme attribute index.html's bootstrap script wrote so the React
// state matches what the page is already rendering — avoids a flicker on
// hydration. Falls back to dark for SSR / non-DOM environments.
function readInitialTheme() {
  if (typeof document === 'undefined') return 'dark'
  const t = document.documentElement.getAttribute('data-theme')
  return t === 'light' ? 'light' : 'dark'
}

function useTheme() {
  const [theme, setTheme] = useState(readInitialTheme)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // private mode etc. — ignore
    }
  }, [theme])
  useEffect(() => {
    const sync = e => {
      if (e.key === THEME_KEY && ['light', 'dark'].includes(e.newValue)) setTheme(e.newValue)
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  return [theme, setTheme]
}

// Force light theme during printing so the dark backgrounds don't waste ink
// and chart colours stay readable on paper. The data-theme attribute is
// mutated synchronously on beforeprint and reverted on afterprint — Recharts
// re-renders automatically because useThemeColors observes that attribute.
// Fires for both the in-app "Export PDF" button (which calls window.print)
// and native Cmd/Ctrl+P.
function usePrintLightTheme(currentTheme) {
  useEffect(() => {
    const root = document.documentElement
    let restoreTo = null
    const before = () => {
      restoreTo = root.getAttribute('data-theme')
      if (restoreTo !== 'light') root.setAttribute('data-theme', 'light')
    }
    const after = () => {
      if (restoreTo && restoreTo !== 'light') {
        root.setAttribute('data-theme', restoreTo)
      }
      restoreTo = null
    }
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [currentTheme])
}

function ThemeToggle({ theme, onToggle }) {
  const isDark = theme === 'dark'
  const label = course ? (isDark ? 'Светлая тема' : 'Тёмная тема')
    : (isDark ? 'Switch to light theme' : 'Switch to dark theme')
  return (
    <button type="button" className="theme-toggle" onClick={onToggle} title={label} aria-label={label}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {isDark ? <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
        </> : <path d="M20.7 14.6A9 9 0 0 1 9.4 3.3a9 9 0 1 0 11.3 11.3Z" />}
      </svg>
    </button>
  )
}

function Header({ theme, onToggleTheme }) {
  return (
    <header className="tool-header print:hidden">
      <div>
        {course ? <>
          <a className="tool-name" href="/analytics-101/">
            <img width="34" height="32" src="/analytics-101/design/logo.svg" alt="" />
            Аналитика 101
          </a>
          <a className="lab-index-link" href={'/analytics-101/ltv.html?' + query}>
            <span>Практика · </span>Калькулятор LTV
          </a>
        </> : <>
          <NavLink to="/" className="tool-name">
            <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
              <rect width="36" height="36" rx="10" fill="#3353eb" />
              <path d="M7 8Q10 25 29 26" fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="15" cy="20.7" r="3.3" fill="#ff8156" stroke="#3353eb" />
              <path d="M16 9h11m-5.5 5.5L27 9" stroke="#9bd1ff" strokeWidth="2" strokeLinecap="round" />
            </svg>
            Retention &amp; LTV
          </NavLink>
          <nav aria-label="Calculator navigation">
            <NavLink to="/" end>Calculator</NavLink>
            <NavLink to="/methodology">Methodology</NavLink>
            <a href="/analytics-101/ltv.html" target="_blank" rel="noopener" title="Practice in Russian">Practice (RU) ↗</a>
          </nav>
          <a className="repo-link" href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </>}
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="border-t border-line px-6 py-4 text-xs text-fg-faint print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <span>
          Power-law model. See the{' '}
          <Link to="/methodology" className="text-fg-dim hover:text-fg">
            methodology page
          </Link>{' '}
          for the formula and what the calculator deliberately does not do.
        </span>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-fg-muted"
        >
          Source on GitHub ↗
        </a>
      </div>
    </footer>
  )
}

export default function App() {
  const [theme, setTheme] = useTheme()
  usePrintLightTheme(theme)
  const toggleTheme = () =>
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  if (course) {
    return <div className="font-sans" lang="ru">
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <Suspense fallback={<p className="p-8">Загружаем задание…</p>}>
        <Lab />
      </Suspense>
    </div>
  }
  return (
    <HashRouter>
      <div className="flex min-h-screen flex-col font-sans">
        <Header theme={theme} onToggleTheme={toggleTheme} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 print:max-w-none">
          <Suspense fallback={<div className="text-fg-faint">Loading…</div>}>
            <Routes>
              <Route path="/" element={<Calculator />} />
              <Route path="/methodology" element={<Methodology />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
      </div>
    </HashRouter>
  )
}
