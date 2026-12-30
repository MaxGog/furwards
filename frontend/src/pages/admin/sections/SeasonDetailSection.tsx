import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, Archive, ArrowLeft, ChevronRight, Clock3 } from 'lucide-react'
import * as api from '../../../services/admin-service.ts'
import { statusLabels, toLocal } from '../utils'

interface Props {
    season: any | null
    run: (action: () => Promise<unknown>, success: string) => Promise<void>
}

export function SeasonDetailSection({ season, run }: Props) {
    const navigate = useNavigate()
    const isNew = !season

    async function createSeason(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        let createdId: string | undefined

        await run(async () => {
            const created: any = await api.adminCreateSeason({
                year: Number(fd.get('year')),
                title: String(fd.get('title')),
                slug: String(fd.get('slug')),
                description: String(fd.get('description') || ''),
            })
            createdId = created?.id
        }, 'Сезон создан')

        if (createdId) navigate(`/admin/seasons/${createdId}`)
        else navigate('/admin')
    }

    async function updateSeason(e: FormEvent<HTMLFormElement>) {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const patch = Object.fromEntries(fd.entries()) as any
        for (const k of ['voting_starts_at', 'voting_ends_at', 'ceremony_starts_at', 'ceremony_ends_at'])
            patch[k] = patch[k] ? new Date(patch[k]).toISOString() : null
        await run(() => api.adminUpdateSeason(season.id, patch), 'Изменения сезона сохранены')
    }

    if (isNew) {
        return (
            <>
                <div className="metro-back-row">
                    <button
                        className="metro-btn metro-btn-quiet"
                        onClick={() => navigate('/admin')}
                    >
                        <ArrowLeft size={16} />Назад
                    </button>
                </div>

                <div className="metro-section-title">
                    <h2>Новый сезон</h2>
                </div>

                <section className="admin-panel">
                    <form className="admin-form-grid" onSubmit={createSeason}>
                        <label>Год
                            <input name="year" type="number" min="2000" max="2200" required placeholder="2027" />
                        </label>
                        <label>Slug
                            <input name="slug" required placeholder="2027" />
                        </label>
                        <label className="wide">Название
                            <input name="title" required placeholder="CLAY AWARDS 2027" />
                        </label>
                        <label className="wide">Описание
                            <textarea name="description" />
                        </label>
                        <button className="metro-btn metro-btn-accent">Создать сезон</button>
                    </form>
                </section>
            </>
        )
    }

    return (
        <>
            <div className="metro-back-row">
                <button
                    className="metro-btn metro-btn-quiet"
                    onClick={() => navigate('/admin')}
                >
                    <ArrowLeft size={16} />Назад
                </button>
            </div>

            <div className="metro-section-title">
                <h2>Управление сезоном</h2>
                <span className={`status-pill status-${season.status}`}>
                    {statusLabels[season.status] || season.status}
                </span>
            </div>

            <div className="admin-actions-row">
                {season.status !== 'archived' && (
                    <button
                        className="button button-outline"
                        onClick={() => {
                            const value = prompt('Продолжительность голосования в днях', '7')
                            if (value && Number(value) >= 1 && Number(value) <= 365)
                                void run(
                                    () => api.adminOpenVoting(season.id, Number(value)),
                                    `Голосование открыто на ${value} дн.`,
                                )
                        }}
                    >
                        <Activity size={16} />Открыть голосование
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
                        <Clock3 size={16} />Закрыть
                    </button>
                )}
                {season.results_published_at && (
                    <button
                        className="button button-quiet"
                        onClick={() => {
                            if (confirm('Снять публикацию результатов?'))
                                void run(
                                    () => api.adminUnpublishResults(season.id),
                                    'Публикация результатов снята',
                                )
                        }}
                    >
                        Снять публикацию
                    </button>
                )}
                {['voting', 'completed'].includes(season.status) && (
                    <button
                        className="button button-quiet"
                        onClick={() => {
                            if (confirm('Архивировать сезон?'))
                                void run(() => api.adminArchiveSeason(season.id), 'Сезон архивирован')
                        }}
                    >
                        <Archive size={16} />В архив
                    </button>
                )}
                <button
                    className="button button-outline"
                    onClick={() => navigate(`/admin/nominations?season=${season.id}`)}
                >
                    Номинации
                </button>
                <button
                    className="button button-primary"
                    onClick={() => navigate(`/admin/seasons/${season.id}/publish`)}
                >
                    Публикация <ChevronRight size={16} />
                </button>
            </div>

            <section className="admin-panel">
                <div className="panel-heading">
                    <div>
                        <span className="eyebrow">SEASON SETTINGS</span>
                        <h2>Настройки сезона</h2>
                    </div>
                </div>
                <form className="admin-form-grid" onSubmit={updateSeason}>
                    <label>Название<input name="title" required defaultValue={season.title} /></label>
                    <label>Статус
                        <select name="status" defaultValue={season.status}>
                            {Object.entries(statusLabels).map(([v, l]) => (
                                <option value={v} key={v}>{l}</option>
                            ))}
                        </select>
                    </label>
                    <label className="wide">Описание
                        <textarea name="description" defaultValue={season.description ?? ''} />
                    </label>
                    <label>Начало голосования
                        <input name="voting_starts_at" type="datetime-local" defaultValue={toLocal(season.voting_starts_at)} />
                    </label>
                    <label>Конец голосования
                        <input name="voting_ends_at" type="datetime-local" defaultValue={toLocal(season.voting_ends_at)} />
                    </label>
                    <label>Тип площадки
                        <select name="venue_kind" defaultValue={season.venue_kind ?? ''}>
                            <option value="">—</option>
                            <option value="online">Онлайн</option>
                            <option value="offline">Офлайн</option>
                            <option value="hybrid">Гибрид</option>
                        </select>
                    </label>
                    <label>Название площадки
                        <input name="venue_name" defaultValue={season.venue_name ?? ''} />
                    </label>
                    <label>Адрес
                        <input name="venue_address" defaultValue={season.venue_address ?? ''} />
                    </label>
                    <label>Город
                        <input name="venue_city" defaultValue={season.venue_city ?? ''} />
                    </label>
                    <label>Страна (ISO-2)
                        <input name="venue_country_code" maxLength={2} defaultValue={season.venue_country_code ?? ''} />
                    </label>
                    <label>URL площадки / трансляции
                        <input name="venue_url" type="url" defaultValue={season.venue_url ?? ''} />
                    </label>
                    <label>Начало церемонии
                        <input name="ceremony_starts_at" type="datetime-local" defaultValue={toLocal(season.ceremony_starts_at)} />
                    </label>
                    <label>Конец церемонии
                        <input name="ceremony_ends_at" type="datetime-local" defaultValue={toLocal(season.ceremony_ends_at)} />
                    </label>
                    <button className="button button-primary">Сохранить настройки</button>
                </form>
            </section>
        </>
    )
}