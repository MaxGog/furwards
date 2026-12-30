import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Activity, Archive, Check, ChevronRight, Clock3, Plus, RefreshCw, ShieldCheck } from 'lucide-react'
import { useAuth } from '../features/auth/AuthProvider.tsx'
import { isSupabaseConfigured } from '../services/supabase/client.ts'
import { isAdmin } from '../services/vote-service.ts'
import * as api from '../services/admin-service.ts'
import { SiteHeader } from '../components/SiteHeader'
import './AdminPage.css'

const statusLabels: Record<string,string> = {
    draft:'Черновик', nominations:'Номинации', voting:'Голосование',
    completed:'Завершён', archived:'Архив',
}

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
            <AdminWorkspace email={user.email ?? ''} onSignOut={signOut} />
        </>
    )
}

function AdminWorkspace({ }: { email: string; onSignOut: () => Promise<void> }) {
    const params = useParams()
    const navigate = useNavigate()
    const routeLocation = useLocation()
    const querySeason = new URLSearchParams(routeLocation.search).get('season')

    const [seasons, setSeasons] = useState<any[]>([])
    const [season, setSeason] = useState<any>(null)
    const [fursonas, setFursonas] = useState<any[]>([])
    const [results, setResults] = useState<any[]>([])
    const [busy, setBusy] = useState(false)
    const [notice, setNotice] = useState('')
    const [error, setError] = useState('')

    const currentPath = routeLocation.pathname
    const onFursonas = currentPath.startsWith('/admin/fursonas')
    const onNominations = currentPath.startsWith('/admin/nominations')
    const onPublish = currentPath.includes('/publish')
    const section = onPublish ? 'publish' : onFursonas ? 'fursonas' : onNominations ? 'nominations' : 'seasons'

    const refresh = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
            const [seasonRows, fursonaRows] = await Promise.all([
                api.adminListSeasons(),
                api.adminListFursonas(),
            ])
            setSeasons(seasonRows ?? [])
            setFursonas(fursonaRows ?? [])

            if (params.seasonId) {
                setSeason(await api.adminGetSeason(params.seasonId))
            } else if (onNominations) {
                const targetId = querySeason ?? (seasonRows?.[0]?.id ?? null)
                if (targetId) setSeason(await api.adminGetSeason(targetId))
                else setSeason(null)
            } else {
                setSeason(null)
            }

            if (params.seasonId && onPublish) {
                setResults(await api.adminVoteResults(params.seasonId))
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Не удалось загрузить данные')
        } finally {
            setBusy(false)
        }
    }, [params.seasonId, currentPath, querySeason, onNominations, onPublish])

    useEffect(() => { void refresh() }, [refresh])

    async function run(action: () => Promise<unknown>, success: string) {
        setBusy(true); setError(''); setNotice('')
        try { await action(); setNotice(success); await refresh() }
        catch (e) { setError(e instanceof Error ? e.message : 'Операция не выполнена') }
        finally { setBusy(false) }
    }

    async function createSeason(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        await run(() => api.adminCreateSeason({
            year: Number(fd.get('year')),
            title: String(fd.get('title')),
            slug: String(fd.get('slug')),
            description: String(fd.get('description') || ''),
        }), 'Сезон создан')
    }

    async function updateSeason(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!season) return
        const fd = new FormData(e.currentTarget)
        const patch = Object.fromEntries(fd.entries()) as any
        for (const k of ['voting_starts_at','voting_ends_at','ceremony_starts_at','ceremony_ends_at'])
            patch[k] = patch[k] ? new Date(patch[k]).toISOString() : null
        await run(() => api.adminUpdateSeason(season.id, patch), 'Изменения сезона сохранены')
    }

    async function createCategory(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        if (!season) return
        const fd = new FormData(e.currentTarget)
        await run(() => api.adminCreateCategory({
            seasonId: season.id,
            title: String(fd.get('title')),
            slug: String(fd.get('slug')),
            description: String(fd.get('description') || ''),
            sortOrder: Number(fd.get('sort_order') || 0),
        }), 'Категория создана')
    }

    async function addNominee(e: FormEvent<HTMLFormElement>, categoryId: string) {
        e.preventDefault()
        if (!season) return
        const fd = new FormData(e.currentTarget)
        await run(() => api.adminAddNominee({
            seasonId: season.id,
            categoryId,
            fursonaId: String(fd.get('fursona_id')),
            sortOrder: Number(fd.get('sort_order') || 0),
            nominationNote: String(fd.get('nomination_note') || ''),
        }), 'Участник добавлен')
    }

    async function updateCategory(e: FormEvent<HTMLFormElement>, categoryId: string) {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        await run(() => api.adminUpdateCategory(categoryId, {
            title: String(fd.get('title')),
            description: String(fd.get('description') || ''),
            icon: String(fd.get('icon') || ''),
            sort_order: Number(fd.get('sort_order') || 0),
            is_active: fd.get('is_active') === 'on',
        }), 'Категория обновлена')
    }

    async function createFursona(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        await run(() => api.adminCreateFursona({
            slug: String(fd.get('slug')),
            displayName: String(fd.get('display_name')),
            ownerName: String(fd.get('owner_name') || ''),
            shortBio: String(fd.get('short_bio') || ''),
            avatarUrl: String(fd.get('avatar_url') || ''),
            bannerUrl: String(fd.get('banner_url') || ''),
            profileUrl: String(fd.get('profile_url') || ''),
        }), 'Профиль фурсоны создан')
    }

    async function updateFursona(e: FormEvent<HTMLFormElement>, fursonaId: string) {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        await run(() => api.adminUpdateFursona(fursonaId, {
            display_name: String(fd.get('display_name')),
            owner_name: String(fd.get('owner_name') || ''),
            short_bio: String(fd.get('short_bio') || ''),
            full_bio: String(fd.get('full_bio') || ''),
            avatar_url: String(fd.get('avatar_url') || ''),
            banner_url: String(fd.get('banner_url') || ''),
            profile_url: String(fd.get('profile_url') || ''),
        }), 'Профиль фурсоны обновлён')
    }

    function changeNominationsSeason(id: string) {
        navigate(`/admin/nominations?season=${id}`)
    }

    let title = 'Управление сезонами'
    if (onPublish) title = 'Публикация результатов'
    else if (onFursonas) title = 'База фурсоны'
    else if (onNominations) title = 'Номинации'
    else if (params.seasonId && season) title = season.title

    const effectiveNominationsSeasonId = querySeason ?? (seasons[0]?.id ?? '')

    return (
        <div className="admin-shell">
            <main className="admin-main">
                <header className="admin-topbar">
                    <div>
                        <span className="eyebrow">WORKSPACE / {section.toUpperCase()}</span>
                        <h1>{title}</h1>
                    </div>
                    <button className="icon-button" onClick={() => void refresh()} title="Обновить" disabled={busy}>
                        <RefreshCw className={busy ? 'spin' : ''}/>
                    </button>
                </header>

                {notice && <div className="admin-notice"><Check size={17}/>{notice}</div>}
                {error && <div className="admin-error">{error}</div>}

                {busy && !seasons.length ? (
                    <div className="admin-state"><span className="spinner"/>Загрузка данных…</div>
                ) : onFursonas ? (
                    <section className="admin-panel">
                        <div className="panel-heading">
                            <div><span className="eyebrow">DIRECTORY</span><h2>Фурсоны</h2></div>
                            <span className="admin-count">{fursonas.length} профилей</span>
                        </div>
                        <div className="admin-table-wrap">
                            <table className="admin-table">
                                <thead><tr><th>Имя</th><th>Владелец</th><th>Slug</th></tr></thead>
                                <tbody>
                                {fursonas.map(f => (
                                    <tr key={f.id}>
                                        <td><strong>{f.display_name}</strong></td>
                                        <td>{f.owner_name || '—'}</td>
                                        <td><code>{f.slug}</code></td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                        {fursonas.map(f => (
                            <details className="admin-category" key={`edit-${f.id}`}>
                                <summary><strong>Редактировать: {f.display_name}</strong><span>{f.slug}</span></summary>
                                <form className="admin-form-grid category-edit" onSubmit={e => void updateFursona(e, f.id)}>
                                    <label>Имя<input name="display_name" defaultValue={f.display_name} required/></label>
                                    <label>Владелец<input name="owner_name" defaultValue={f.owner_name ?? ''}/></label>
                                    <label className="wide">Краткое описание<input name="short_bio" defaultValue={f.short_bio ?? ''}/></label>
                                    <label className="wide">Полное описание<textarea name="full_bio" defaultValue={f.full_bio ?? ''}/></label>
                                    <label>Avatar URL<input name="avatar_url" type="url" defaultValue={f.avatar_url ?? ''}/></label>
                                    <label>Banner URL<input name="banner_url" type="url" defaultValue={f.banner_url ?? ''}/></label>
                                    <label className="wide">Profile URL<input name="profile_url" type="url" defaultValue={f.profile_url ?? ''}/></label>
                                    <button className="button button-outline">Сохранить профиль</button>
                                </form>
                            </details>
                        ))}
                        <form className="admin-form-grid category-create" onSubmit={createFursona}>
                            <h3 className="wide">Добавить профиль</h3>
                            <label>Отображаемое имя<input name="display_name" required/></label>
                            <label>Slug<input name="slug" required/></label>
                            <label>Владелец<input name="owner_name"/></label>
                            <label>Краткое описание<input name="short_bio"/></label>
                            <label>Avatar URL<input name="avatar_url" type="url"/></label>
                            <label>Banner URL<input name="banner_url" type="url"/></label>
                            <label className="wide">Profile URL<input name="profile_url" type="url"/></label>
                            <button className="button button-primary"><Plus size={16}/>Создать профиль</button>
                        </form>
                    </section>
                ) : onNominations ? (
                    <section className="admin-panel">
                        <div className="panel-heading">
                            <div><span className="eyebrow">CATEGORIES</span><h2>Номинации сезона</h2></div>
                            <label className="admin-season-select">
                                Сезон
                                <select
                                    value={effectiveNominationsSeasonId}
                                    onChange={e => changeNominationsSeason(e.target.value)}
                                >
                                    {seasons.map(s => (
                                        <option key={s.id} value={s.id}>{s.title}</option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        {season ? (
                            <>
                                {(season.categories ?? []).map((c: any) => (
                                    <details className="admin-category" key={c.id}>
                                        <summary>
                                            <strong>{c.title}</strong>
                                            <span>{c.nominees?.length ?? 0} участников</span>
                                        </summary>
                                        <div className="admin-category-content">
                                            <form className="admin-form-grid category-edit" onSubmit={e => void updateCategory(e, c.id)}>
                                                <label>Название<input name="title" defaultValue={c.title} required/></label>
                                                <label>Описание<input name="description" defaultValue={c.description ?? ''}/></label>
                                                <label>Иконка<input name="icon" defaultValue={c.icon ?? ''}/></label>
                                                <label>Порядок<input name="sort_order" type="number" defaultValue={c.sort_order ?? 0}/></label>
                                                <label className="admin-checkbox">
                                                    <input type="checkbox" name="is_active" defaultChecked={c.is_active}/> Активна
                                                </label>
                                                <button className="button button-outline">Сохранить категорию</button>
                                            </form>
                                            {(c.nominees ?? []).map((n: any) => (
                                                <div className="admin-nominee-line" key={n.id}>
                                                    <span>{n.fursona?.display_name ?? n.display_name ?? 'Участник'}</span>
                                                    <span className={`status-pill ${n.is_approved ? 'status-completed' : 'status-draft'}`}>
                                                        {n.is_approved ? 'Одобрен' : 'Ожидает'}
                                                    </span>
                                                    <button
                                                        className="button button-quiet"
                                                        onClick={() => void run(
                                                            () => api.adminSetNomineeApproved(n.id, !n.is_approved),
                                                            n.is_approved ? 'Одобрение снято' : 'Участник одобрен',
                                                        )}
                                                    >
                                                        {n.is_approved ? 'Снять' : 'Одобрить'}
                                                    </button>
                                                    <button
                                                        className="button button-danger"
                                                        onClick={() => {
                                                            if (confirm('Удалить номинанта?'))
                                                                void run(() => api.adminDeleteNominee(n.id), 'Участник удалён')
                                                        }}
                                                    >
                                                        Удалить
                                                    </button>
                                                </div>
                                            ))}
                                            <form className="admin-inline-form" onSubmit={e => void addNominee(e, c.id)}>
                                                <select name="fursona_id" required defaultValue="">
                                                    <option value="" disabled>Выбрать фурсону</option>
                                                    {fursonas.map(f => (
                                                        <option value={f.id} key={f.id}>
                                                            {f.display_name}{f.owner_name ? ` — ${f.owner_name}` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                                <input name="sort_order" type="number" defaultValue="0" aria-label="Порядок"/>
                                                <input name="nomination_note" placeholder="Заметка (необязательно)"/>
                                                <button className="button button-primary"><Plus size={15}/>Добавить</button>
                                            </form>
                                        </div>
                                    </details>
                                ))}
                                <form className="admin-form-grid category-create" onSubmit={createCategory}>
                                    <h3 className="wide">Добавить номинацию</h3>
                                    <label>Название<input name="title" required/></label>
                                    <label>Slug<input name="slug" required/></label>
                                    <label className="wide">Описание<input name="description"/></label>
                                    <label>Порядок<input name="sort_order" type="number" defaultValue="0"/></label>
                                    <button className="button button-primary">Создать категорию</button>
                                </form>
                            </>
                        ) : (
                            <p className="muted">Выберите сезон для редактирования номинаций.</p>
                        )}
                    </section>
                ) : params.seasonId && season ? (
                    onPublish ? (
                        <section className="admin-panel">
                            <div className="panel-heading">
                                <div><span className="eyebrow">RESULTS</span><h2>Предпросмотр результатов</h2></div>
                                <button
                                    className="button button-primary"
                                    onClick={() => {
                                        if (confirm('Опубликовать результаты? Они станут видны всем посетителям.'))
                                            void run(() => api.adminPublishSeason(season.id), 'Результаты опубликованы')
                                    }}
                                >
                                    Опубликовать
                                </button>
                            </div>
                            {results.map(r => {
                                const category = season.categories?.find((item: any) => item.id === r.category_id)
                                const nominee = category?.nominees?.find((item: any) => item.id === r.nominee_id)
                                return (
                                    <div className="admin-result-row" key={`${r.category_id}-${r.nominee_id}`}>
                                        <span>{category?.title || r.category_id}</span>
                                        <strong>{nominee?.fursona?.display_name || nominee?.display_name || r.nominee_id}</strong>
                                        <b>{r.vote_count}</b>
                                    </div>
                                )
                            })}
                            {!results.length && <p className="muted">Нет голосов для отображения.</p>}
                        </section>
                    ) : (
                        <>
                            <div className="admin-actions-row">
                                <span className={`status-pill status-${season.status}`}>
                                    {statusLabels[season.status] || season.status}
                                </span>
                                {season.status !== 'archived' && (
                                    <button
                                        className="button button-outline"
                                        onClick={() => {
                                            const value = prompt('Продолжительность голосования в днях', '7')
                                            if (value && Number(value) >= 1 && Number(value) <= 365)
                                                void run(() => api.adminOpenVoting(season.id, Number(value)),
                                                    `Голосование открыто на ${value} дн.`)
                                        }}
                                    >
                                        <Activity size={16}/>Открыть голосование
                                    </button>
                                )}
                                {season.status === 'voting' && (
                                    <button
                                        className="button button-outline"
                                        onClick={() => {
                                            if (confirm('Закрыть голосование?'))
                                                void run(() => api.adminCloseVoting(season.id), 'Голосование закрыто')
                                        }}
                                    >
                                        <Clock3 size={16}/>Закрыть
                                    </button>
                                )}
                                {season.results_published_at && (
                                    <button
                                        className="button button-quiet"
                                        onClick={() => {
                                            if (confirm('Снять публикацию результатов?'))
                                                void run(() => api.adminUnpublishResults(season.id),
                                                    'Публикация результатов снята')
                                        }}
                                    >
                                        Снять публикацию
                                    </button>
                                )}
                                {['voting','completed'].includes(season.status) && (
                                    <button
                                        className="button button-quiet"
                                        onClick={() => {
                                            if (confirm('Архивировать сезон?'))
                                                void run(() => api.adminArchiveSeason(season.id), 'Сезон архивирован')
                                        }}
                                    >
                                        <Archive size={16}/>В архив
                                    </button>
                                )}
                                <Link
                                    className="button button-outline"
                                    to={`/admin/nominations?season=${season.id}`}
                                >
                                    Номинации
                                </Link>
                                <Link
                                    className="button button-primary"
                                    to={`/admin/seasons/${season.id}/publish`}
                                >
                                    Публикация <ChevronRight size={16}/>
                                </Link>
                            </div>

                            <section className="admin-panel">
                                <div className="panel-heading">
                                    <div><span className="eyebrow">SEASON SETTINGS</span><h2>Настройки сезона</h2></div>
                                </div>
                                <form className="admin-form-grid" onSubmit={updateSeason}>
                                    <label>Название<input name="title" required defaultValue={season.title}/></label>
                                    <label>Статус
                                        <select name="status" defaultValue={season.status}>
                                            {Object.entries(statusLabels).map(([v,l]) => (
                                                <option value={v} key={v}>{l}</option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className="wide">Описание<textarea name="description" defaultValue={season.description ?? ''}/></label>
                                    <label>Начало голосования<input name="voting_starts_at" type="datetime-local" defaultValue={toLocal(season.voting_starts_at)}/></label>
                                    <label>Конец голосования<input name="voting_ends_at" type="datetime-local" defaultValue={toLocal(season.voting_ends_at)}/></label>
                                    <label>Тип площадки
                                        <select name="venue_kind" defaultValue={season.venue_kind ?? ''}>
                                            <option value="">—</option>
                                            <option value="online">Онлайн</option>
                                            <option value="offline">Офлайн</option>
                                            <option value="hybrid">Гибрид</option>
                                        </select>
                                    </label>
                                    <label>Название площадки<input name="venue_name" defaultValue={season.venue_name ?? ''}/></label>
                                    <label>Адрес<input name="venue_address" defaultValue={season.venue_address ?? ''}/></label>
                                    <label>Город<input name="venue_city" defaultValue={season.venue_city ?? ''}/></label>
                                    <label>Страна (ISO-2)<input name="venue_country_code" maxLength={2} defaultValue={season.venue_country_code ?? ''}/></label>
                                    <label>URL площадки / трансляции<input name="venue_url" type="url" defaultValue={season.venue_url ?? ''}/></label>
                                    <label>Начало церемонии<input name="ceremony_starts_at" type="datetime-local" defaultValue={toLocal(season.ceremony_starts_at)}/></label>
                                    <label>Конец церемонии<input name="ceremony_ends_at" type="datetime-local" defaultValue={toLocal(season.ceremony_ends_at)}/></label>
                                    <button className="button button-primary">Сохранить настройки</button>
                                </form>
                            </section>
                        </>
                    )
                ) : (
                    <>
                        <section className="admin-panel">
                            <div className="panel-heading">
                                <div><span className="eyebrow">OVERVIEW</span><h2>Сезоны</h2></div>
                                <span className="admin-count">{seasons.length} всего</span>
                            </div>
                            <div className="season-list">
                                {seasons.map(s => (
                                    <Link to={`/admin/seasons/${s.id}`} className="season-row" key={s.id}>
                                        <div>
                                            <strong>{s.title}</strong>
                                            <small>{s.year} · {s.categories_count ?? 0} номинаций · {s.nominees_count ?? 0} участников</small>
                                        </div>
                                        <span className={`status-pill status-${s.status}`}>
                                            {statusLabels[s.status] || s.status}
                                        </span>
                                        <ChevronRight/>
                                    </Link>
                                ))}
                            </div>
                        </section>
                        <section className="admin-panel">
                            <div className="panel-heading">
                                <div><span className="eyebrow">NEW SEASON</span><h2>Создать сезон</h2></div>
                            </div>
                            <form className="admin-form-grid" onSubmit={createSeason}>
                                <label>Год<input name="year" type="number" min="2000" max="2200" required placeholder="2027"/></label>
                                <label>Slug<input name="slug" required placeholder="2027"/></label>
                                <label className="wide">Название<input name="title" required placeholder="CLAY AWARDS 2027"/></label>
                                <label className="wide">Описание<textarea name="description"/></label>
                                <button className="button button-primary"><Plus size={16}/>Создать сезон</button>
                            </form>
                        </section>
                    </>
                )}
            </main>
        </div>
    )
}

function toLocal(value?: string | null) {
    if (!value) return ''
    const d = new Date(value)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}