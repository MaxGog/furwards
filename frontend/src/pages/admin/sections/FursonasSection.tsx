import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import * as api from '../../../services/admin-service.ts'

interface Props {
    fursonas: any[]
    run: (action: () => Promise<unknown>, success: string) => Promise<void>
}

export function FursonasSection({ fursonas, run }: Props) {
    const [editingId, setEditingId] = useState<string | null>(null)
    const [creating, setCreating] = useState(false)

    const editing = editingId ? fursonas.find(f => f.id === editingId) ?? null : null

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
        setCreating(false)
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

    if (editing) {
        return (
            <>
                <div className="metro-back-row">
                    <button
                        className="metro-btn metro-btn-quiet"
                        onClick={() => setEditingId(null)}
                    >
                        <ArrowLeft size={16} />К списку участников
                    </button>
                </div>

                <div className="metro-section-title">
                    <h2>Редактирование участника</h2>
                </div>

                <section className="admin-panel">
                    <div className="panel-heading">
                        <div>
                            <span className="eyebrow">PARTICIPANT</span>
                            <h2>{editing.display_name}</h2>
                        </div>
                        <code className="metro-code">{editing.slug}</code>
                    </div>

                    <form
                        className="admin-form-grid"
                        key={editing.id}
                        onSubmit={e => void updateFursona(e, editing.id)}
                    >
                        <label>Имя
                            <input name="display_name" defaultValue={editing.display_name} required />
                        </label>
                        <label>Владелец
                            <input name="owner_name" defaultValue={editing.owner_name ?? ''} />
                        </label>
                        <label className="wide">Краткое описание
                            <input name="short_bio" defaultValue={editing.short_bio ?? ''} />
                        </label>
                        <label className="wide">Полное описание
                            <textarea name="full_bio" defaultValue={editing.full_bio ?? ''} />
                        </label>
                        <label>Avatar URL
                            <input name="avatar_url" type="url" defaultValue={editing.avatar_url ?? ''} />
                        </label>
                        <label>Banner URL
                            <input name="banner_url" type="url" defaultValue={editing.banner_url ?? ''} />
                        </label>
                        <label className="wide">Profile URL
                            <input name="profile_url" type="url" defaultValue={editing.profile_url ?? ''} />
                        </label>
                        <button className="metro-btn metro-btn-accent">Сохранить профиль</button>
                    </form>
                </section>
            </>
        )
    }

    if (creating) {
        return (
            <>
                <div className="metro-back-row">
                    <button
                        className="metro-btn metro-btn-quiet"
                        onClick={() => setCreating(false)}
                    >
                        <ArrowLeft size={16} />К списку участников
                    </button>
                </div>

                <div className="metro-section-title">
                    <h2>Новый участник</h2>
                </div>

                <section className="admin-panel">
                    <form className="admin-form-grid" onSubmit={createFursona}>
                        <label>Отображаемое имя
                            <input name="display_name" required />
                        </label>
                        <label>Slug
                            <input name="slug" required />
                        </label>
                        <label>Владелец
                            <input name="owner_name" />
                        </label>
                        <label>Краткое описание
                            <input name="short_bio" />
                        </label>
                        <label>Avatar URL
                            <input name="avatar_url" type="url" />
                        </label>
                        <label>Banner URL
                            <input name="banner_url" type="url" />
                        </label>
                        <label className="wide">Profile URL
                            <input name="profile_url" type="url" />
                        </label>
                        <button className="metro-btn metro-btn-accent">
                            <Plus size={16} />Создать профиль
                        </button>
                    </form>
                </section>
            </>
        )
    }

    return (
        <section className="admin-panel">
            <div className="panel-heading">
                <h2>Участники</h2>
            </div>

            <div className="fursona-tiles">
                <button
                    className="fursona-tile fursona-tile-create"
                    onClick={() => setCreating(true)}
                >
                    <Plus size={30} />
                    <span>Добавить участника</span>
                </button>

                {fursonas.map(f => (
                    <button
                        className="fursona-tile"
                        key={f.id}
                        onClick={() => setEditingId(f.id)}
                    >
                        {f.avatar_url ? (
                            <img
                                className="fursona-tile-avatar"
                                src={f.avatar_url}
                                alt=""
                                loading="lazy"
                            />
                        ) : (
                            <span className="fursona-tile-avatar-fallback">
                                {(f.display_name || '?').charAt(0).toUpperCase()}
                            </span>
                        )}
                        <strong className="fursona-tile-name">{f.display_name}</strong>
                        {f.owner_name && (
                            <small className="fursona-tile-owner">{f.owner_name}</small>
                        )}
                        <code className="fursona-tile-slug">{f.slug}</code>
                    </button>
                ))}
            </div>

            {fursonas.length === 0 && (
                <div className="metro-empty">Пока нет участников</div>
            )}
        </section>
    )
}