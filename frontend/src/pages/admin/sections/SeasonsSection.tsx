import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import * as api from '../../../services/admin-service.ts'
import { statusLabels } from '../utils'

interface Props {
    seasons: any[]
    run: (action: () => Promise<unknown>, success: string) => Promise<void>
}

export function SeasonsSection({ seasons, run }: Props) {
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

    return (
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
    )
}