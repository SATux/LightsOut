import { useState, useCallback, useEffect } from 'react'
import { NavLink, Outlet } from 'react-router'
import { ToastNotification } from '../common/ToastNotification'
import { ConnectivityBanner } from '../common/ConnectivityBanner'
import { useConnectionNotifier } from '../../hooks/useConnectionNotifier'
import './AppShell.css'

interface NavItem {
  path: string
  label: string
  icon: string
}

const navItems: NavItem[] = [
  { path: '/live', label: 'Live', icon: '🏎' },
  { path: '/sessions', label: 'Sessions', icon: '📅' },
  { path: '/telemetry', label: 'Telemetry', icon: '📊' },
  { path: '/strategy', label: 'Strategy', icon: '🔧' },
  { path: '/settings', label: 'Settings', icon: '⚙️' },
  { path: '/admin', label: 'Admin', icon: '🛠' },
]

export function AppShell() {
  useConnectionNotifier()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof document !== 'undefined') {
      return (document.documentElement.getAttribute('data-theme') as 'dark' | 'light') || 'dark'
    }
    return 'dark'
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => !prev)
  }, [])

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false)
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }, [])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape' && sidebarOpen) {
        closeSidebar()
      }
    },
    [sidebarOpen, closeSidebar]
  )

  return (
    <div className="app-shell" onKeyDown={handleKeyDown}>
      <a href="#main-content" className="skip-to-content">
        Skip to content
      </a>

      <header className="app-header" role="banner">
        <button
          className="sidebar-toggle"
          onClick={toggleSidebar}
          aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={sidebarOpen}
          aria-controls="sidebar-nav"
        >
          <span className="hamburger-icon" aria-hidden="true">
            {sidebarOpen ? '✕' : '☰'}
          </span>
        </button>

        <h1 className="app-title">F1 Dashboard</h1>

        <button
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          <span aria-hidden="true">{theme === 'dark' ? '☀️' : '🌙'}</span>
        </button>
      </header>

      <ConnectivityBanner />
      <ToastNotification />

      <div className="app-body">
        <nav
          id="sidebar-nav"
          className={`sidebar ${sidebarOpen ? 'sidebar--open' : ''}`}
          aria-label="Main navigation"
        >
          <ul className="nav-list" role="list">
            {navItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `nav-link ${isActive ? 'nav-link--active' : ''}`
                  }
                  onClick={closeSidebar}
                  aria-current={undefined}
                >
                  <span className="nav-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="nav-label">{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {sidebarOpen && (
          <div
            className="sidebar-overlay"
            onClick={closeSidebar}
            aria-hidden="true"
          />
        )}

        <main id="main-content" className="main-content" role="main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
