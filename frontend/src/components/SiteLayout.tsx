import { Link, Outlet } from 'react-router-dom'
import { SiteHeader } from './SiteHeader.tsx'
import './SiteLayout.css'

export function SiteLayout() {
    return (
        <div className="site-shell">
            <SiteHeader />
            <main><Outlet /></main>
            <footer className="site-footer">
                <Link className="brand brand-small" to="/">
                    <img src="/assets/images/2026/clay-awards-logo.webp" alt="" />
                    <span>FURWARDS<span className="brand-dot">.</span></span>
                </Link>
                <p>Создано сообществом. Для сообщества.</p>
                <span>© {new Date().getFullYear()} FURWARDS</span>
            </footer>
        </div>
    )
}