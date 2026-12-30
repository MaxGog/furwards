import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import * as api from '../../../services/admin-service.ts'

interface Props {
    fursonas: any[]
    run: (action: () => Promise<unknown>, success: string) => Promise<void>
}

export function FursonasSection({ fursonas, run }: Props) {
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

    return (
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
    )
}