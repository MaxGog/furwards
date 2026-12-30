export const statusLabels: Record<string, string> = {
    draft: 'Черновик', nominations: 'Номинации', voting: 'Голосование',
    completed: 'Завершён', archived: 'Архив',
}

export function toLocal(value?: string | null) {
    if (!value) return ''
    const d = new Date(value)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}