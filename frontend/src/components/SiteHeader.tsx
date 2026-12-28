import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthProvider'
import { AuthDialog } from '../features/auth/AuthDialog'

export function SiteHeader() {
    const [authOpen, setAuthOpen] = useState(false)
    const { user, isAdmin, signOut } = useAuth()
    const location = useLocation()

    const nav = [
        { to: '/', label: 'Главная', end: true },
        { to: '/#nominations', label: 'Номинации' },
        { to: '/results', label: 'Результаты' },
        { to: '/#about', label: 'О премии' },
    ]

    const onAdmin = location.pathname.startsWith('/admin')

    return (
        <>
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

                    {user && isAdmin && !onAdmin && (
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

            <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
        </>
    )
}