import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthProvider.tsx'
import { AuthDialog } from '../features/auth/AuthDialog.tsx'

interface NavItem {
    to: string
    label: string
    match: (pathname: string, activeSection: string | null) => boolean
}

const HOME_SECTIONS = ['home', 'nominations', 'about']

const SITE_NAV: NavItem[] = [
    { to: '/', label: 'Главная', match: (p, s) => p === '/' && (s === 'home' || s === null) },
    { to: '/#nominations', label: 'Номинации', match: (p, s) => p === '/' && s === 'nominations' },
    { to: '/results', label: 'Результаты', match: p => p === '/results' },
    { to: '/#about', label: 'О премии', match: (p, s) => p === '/' && s === 'about' },
]

const ADMIN_NAV: NavItem[] = [
    { to: '/admin', label: 'Сезоны', match: p => p === '/admin' || p.startsWith('/admin/seasons') },
    { to: '/admin/fursonas', label: 'Фурсоны', match: p => p.startsWith('/admin/fursonas') },
    { to: '/admin/nominations', label: 'Номинации', match: p => p.startsWith('/admin/nominations') },
]

export function SiteHeader() {
    const [authOpen, setAuthOpen] = useState(false)
    const [activeSection, setActiveSection] = useState<string | null>(null)
    const { user, isAdmin, signOut } = useAuth()
    const location = useLocation()
    const onAdmin = location.pathname.startsWith('/admin')
    const nav = onAdmin ? ADMIN_NAV : SITE_NAV

    // Scroll spy: следит, какая секция сейчас в фокусе на главной
    useEffect(() => {
        if (onAdmin || location.pathname !== '/') {
            setActiveSection(null)
            return
        }

        let intersectionObserver: IntersectionObserver | null = null
        let mutationObserver: MutationObserver | null = null

        const setup = (): boolean => {
            const elements = HOME_SECTIONS
                .map(id => document.getElementById(id))
                .filter((el): el is HTMLElement => el !== null)

            if (!elements.length) return false

            intersectionObserver = new IntersectionObserver(
                entries => {
                    const visible = entries
                        .filter(e => e.isIntersecting)
                        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
                    if (visible.length > 0) {
                        setActiveSection(visible[0].target.id)
                    }
                },
                // Считаем "активной" только секцию, попавшую в центральную полосу вьюпорта
                { rootMargin: '-40% 0px -50% 0px', threshold: 0 }
            )

            elements.forEach(el => intersectionObserver!.observe(el))
            return true
        }

        if (!setup()) {
            // HomePage ещё грузится — ждём появления секций в DOM
            mutationObserver = new MutationObserver(() => {
                if (setup()) {
                    mutationObserver?.disconnect()
                    mutationObserver = null
                }
            })
            mutationObserver.observe(document.body, { childList: true, subtree: true })
        }

        return () => {
            intersectionObserver?.disconnect()
            mutationObserver?.disconnect()
        }
    }, [onAdmin, location.pathname])

    return (
        <>
            <header className="site-header">
                <Link className="brand" to={onAdmin ? '/admin' : '/'}>
                    <img src="/assets/images/2026/clay-awards-logo.webp" alt="" />
                    <span>FURWARDS<span className="brand-dot">.</span></span>
                </Link>

                <nav className="main-nav" aria-label="Основная навигация">
                    {nav.map(item => (
                        <Link
                            key={item.label}
                            to={item.to}
                            className={item.match(location.pathname, activeSection) ? 'active' : ''}
                        >
                            {item.label}
                        </Link>
                    ))}
                </nav>

                <div className="header-actions">
                    {onAdmin ? (
                        <>
                            {user && <span className="header-user">{user.email}</span>}
                            <Link className="button button-quiet" to="/">На сайт</Link>
                            {user && (
                                <button className="button button-quiet" onClick={() => void signOut()}>
                                    Выйти
                                </button>
                            )}
                        </>
                    ) : (
                        <>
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
                        </>
                    )}
                </div>
            </header>

            <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
        </>
    )
}