import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import * as api from '../../../services/admin-service.ts'

interface Props {
    season: any
    seasons: any[]
    fursonas: any[]
    run: (action: () => Promise<unknown>, success: string) => Promise<void>
    effectiveNominationsSeasonId: string
    onSeasonChange: (id: string) => void
}

export function NominationsSection({
                                       season, seasons, fursonas, run, effectiveNominationsSeasonId, onSeasonChange,
                                   }: Props) {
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

    return (
        <section className="admin-panel">
            <div className="panel-heading">
                <div><span className="eyebrow">CATEGORIES</span><h2>Номинации сезона</h2></div>
                <label className="admin-season-select">
                    Сезон
                    <select
                        value={effectiveNominationsSeasonId}
                        onChange={e => onSeasonChange(e.target.value)}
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
    )
}