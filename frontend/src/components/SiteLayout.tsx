import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthProvider'
import { AuthDialog } from '../features/auth/AuthDialog'
import './SiteLayout.css'

export function SiteLayout() {
  const [authOpen, setAuthOpen] = useState(false)
  const { user, isAdmin, signOut } = useAuth()
  const location = useLocation()

  const nav = [
    { to: '/', label: 'Главная', end: true },
    { to: '/#nominations', label: 'Номинации' },
    { to: '/results', label: 'Результаты' },
    { to: '/#about', label: 'О премии' },
  ]

  return (
      <div className="site-shell">
        <header className="site-header">
          <Link className="brand" to="/">
            <img src="/assets/images/2026/clay-awards-logo.webp" alt="" />
            <span>FURWARDS<span className="brand-dot">.</span></span>
          </Link>

          <nav className="main-nav" aria-label="Основная навигация">
            {nav.map(item => (
                <NavLink
                    key={item.label}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                        isActive && (item.to === '/' || location.pathname === '/results')
                            ? 'active'
                            : ''
                    }
                >
                  {item.label}
                </NavLink>
            ))}
          </nav>

          <div className="header-actions">
            {!user && (
                <button
                    className="button button-primary"
                    onClick={() => setAuthOpen(true)}
                >
                  Войти
                </button>
            )}

            {user && isAdmin && (
                <Link className="button button-primary" to="/admin">
                  Админ панель
                </Link>
            )}

            {user && (
                <button
                    className="button button-quiet"
                    onClick={() => void signOut()}
                >
                  Выйти
                </button>
            )}
          </div>
        </header>

        <main><Outlet /></main>

        <footer className="site-footer">
          <Link className="brand brand-small" to="/">
            <img src="/assets/images/2026/clay-awards-logo.webp" alt="" />
            <span>FURWARDS<span className="brand-dot">.</span></span>
          </Link>
          <p>Создано сообществом. Для сообщества.</p>
          <span>© {new Date().getFullYear()} FURWARDS</span>
        </footer>

        <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
      </div>
  )
}