import * as api from '../../../services/admin-service.ts'

interface Props {
    season: any
    results: any[]
    run: (action: () => Promise<unknown>, success: string) => Promise<void>
}

export function PublishSection({ season, results, run }: Props) {
    return (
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
    )
}