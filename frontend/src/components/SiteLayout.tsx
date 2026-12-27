import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { useAuth } from '../features/auth/AuthProvider'
import { AuthDialog } from '../features/auth/AuthDialog'

export function SiteLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const { user, signOut } = useAuth()
  const location = useLocation()
  const nav = [{ to: '/', label: 'Главная', end: true }, { to: '/#nominations', label: 'Номинации' }, { to: '/results', label: 'Результаты' }, { to: '/#about', label: 'О премии' }]
  const closeMenu = () => setMenuOpen(false)
  return <div className="site-shell">
    <header className="site-header">
      <Link className="brand" to="/" onClick={closeMenu}><img src="/assets/images/2026/clay-awards-logo.webp" alt="" /><span>FURWARDS<span className="brand-dot">.</span></span></Link>
      <button className="icon-button mobile-menu" aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
      <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'}>{nav.map(item => <NavLink key={item.label} to={item.to} end={item.end} onClick={closeMenu} className={({ isActive }) => isActive && (item.to === '/' || location.pathname === '/results') ? 'active' : ''}>{item.label}</NavLink>)}</nav>
      <div className="header-actions">{user ? <><span className="user-email">{user.email}</span><button className="button button-quiet" onClick={() => void signOut()}>Выйти</button></> : <button className="button button-quiet" onClick={() => setAuthOpen(true)}>Войти</button>}<Link className="button button-primary header-cta" to="/#nominations">Голосовать <ArrowUpRight size={16} /></Link></div>
    </header>
    <main><Outlet /></main>
    <footer className="site-footer"><Link className="brand brand-small" to="/"><img src="/assets/images/2026/clay-awards-logo.webp" alt="" /><span>FURWARDS<span className="brand-dot">.</span></span></Link><p>Создано сообществом. Для сообщества.</p><span>© {new Date().getFullYear()} FURWARDS</span></footer>
    <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
  </div>
}
