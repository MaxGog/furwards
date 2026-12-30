import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { statusLabels } from '../utils'

interface Props {
    seasons: any[]
}

export function SeasonsSection({ seasons }: Props) {
    const [query, setQuery] = useState('')
    const navigate = useNavigate()

    const filtered = seasons.filter(s => {
        const q = query.trim().toLowerCase()
        if (!q) return true
        return s.title.toLowerCase().includes(q) || String(s.year).includes(q)
    })

    return (
        <section className="admin-panel">
            <div className="metro-toolbar">
                <div className="metro-search">
                    <Search size={16} />
                    <input
                        type="text"
                        placeholder="Поиск по названию..."
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                    />
                </div>
                <button
                    className="metro-btn metro-btn-accent"
                    onClick={() => navigate('/admin/seasons/new')}
                >
                    <Plus size={16} />Создать сезон
                </button>
            </div>

            <div className="season-list">
                {filtered.map(s => (
                    <Link to={`/admin/seasons/${s.id}`} className="season-row" key={s.id}>
                        <div>
                            <strong>{s.title}</strong>
                            <small>
                                {s.year} · {s.categories_count ?? 0} номинаций · {s.nominees_count ?? 0} участников
                            </small>
                        </div>
                        <span className={`status-pill status-${s.status}`}>
                            {statusLabels[s.status] || s.status}
                        </span>
                        <ChevronRight />
                    </Link>
                ))}
                {filtered.length === 0 && (
                    <div className="metro-empty">Ничего не найдено</div>
                )}
            </div>
        </section>
    )
}