import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { useAuth } from '../features/auth/AuthProvider.tsx'
import { isSupabaseConfigured } from '../services/supabase/client.ts'
import { isAdmin } from '../services/vote-service.ts'
import { SiteHeader } from '../components/SiteHeader'
import { AdminWorkspace } from './admin/AdminWorkspace'
import './AdminPage.css'

export function AdminPage() {
    const { user, loading: authLoading, signOut } = useAuth()
    const [authorized, setAuthorized] = useState(false)
    const [checking, setChecking] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {
        document.title = 'Администрирование — Furwards'
        let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
        const created = !robots
        if (!robots) {
            robots = document.createElement('meta')
            robots.name = 'robots'
            document.head.appendChild(robots)
        }
        const previous = robots.content
        robots.content = 'noindex, nofollow'
        return () => {
            if (created) robots?.remove()
            else if (robots) robots.content = previous
        }
    }, [])

    useEffect(() => {
        let alive = true
        ;(async () => {
            if (authLoading) return
            if (!isSupabaseConfigured) {
                setError('Supabase не настроен. Заполните frontend/.env.local.')
                setChecking(false)
                return
            }
            if (!user) {
                setAuthorized(false)
                setChecking(false)
                return
            }
            try {
                const allowed = await isAdmin()
                if (alive) {
                    setAuthorized(allowed)
                    setError(allowed ? '' : 'У вашей учётной записи нет прав администратора.')
                }
            } catch (e) {
                if (alive) setError(e instanceof Error ? e.message : 'Не удалось проверить права')
            } finally {
                if (alive) setChecking(false)
            }
        })()
        return () => { alive = false }
    }, [user, authLoading])

    if (checking) return (
        <>
            <SiteHeader />
            <div className="admin-state"><span className="spinner"/>Проверяем доступ…</div>
        </>
    )

    if (!user) return (
        <>
            <SiteHeader />
            <div className="admin-gate">
                <ShieldCheck size={42}/>
                <span className="eyebrow">FURWARDS CONTROL ROOM</span>
                <h1>Вход для<br/><em>организаторов.</em></h1>
                <p>Авторизуйтесь на публичной странице, затем откройте административную панель.</p>
                <Link className="button button-primary" to="/">На главную</Link>
            </div>
        </>
    )

    if (!authorized) return (
        <>
            <SiteHeader />
            <div className="admin-gate">
                <ShieldCheck size={42}/>
                <h1>Доступ ограничен</h1>
                <p>{error}</p>
                <button className="button button-outline" onClick={() => void signOut()}>Выйти</button>
            </div>
        </>
    )

    return (
        <>
            <SiteHeader />
            <AdminWorkspace />
        </>
    )
}