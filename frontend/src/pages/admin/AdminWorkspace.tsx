import type { ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { useAdminData } from './useAdminData'
import { SeasonsSection } from './sections/SeasonsSection'
import { SeasonDetailSection } from './sections/SeasonDetailSection'
import { NominationsSection } from './sections/NominationsSection'
import { FursonasSection } from './sections/FursonasSection'
import { PublishSection } from './sections/PublishSection'

export function AdminWorkspace() {
    const params = useParams()
    const navigate = useNavigate()
    const routeLocation = useLocation()
    const querySeason = new URLSearchParams(routeLocation.search).get('season')

    const currentPath = routeLocation.pathname
    const isNewSeason = params.seasonId === 'new'
    const onFursonas = currentPath.startsWith('/admin/fursonas')
    const onNominations = currentPath.startsWith('/admin/nominations')
    const onPublish = currentPath.includes('/publish')
    //const section = onPublish ? 'publish' : onFursonas ? 'fursonas' : onNominations ? 'nominations' : 'seasons'

    const {
        seasons, season, fursonas, results,
        busy, notice, error, run,
    } = useAdminData({
        seasonId: params.seasonId,
        needNominationsSeason: onNominations,
        needPublishResults: onPublish,
        querySeason,
    })

    const effectiveNominationsSeasonId = querySeason ?? (seasons[0]?.id ?? '')

    function changeNominationsSeason(id: string) {
        navigate(`/admin/nominations?season=${id}`)
    }

    let content: ReactNode
    if (busy && !seasons.length) {
        content = <div className="admin-state"><span className="spinner" />Загрузка данных…</div>
    } else if (onFursonas) {
        content = <FursonasSection fursonas={fursonas} run={run} />
    } else if (onNominations) {
        content = (
            <NominationsSection
                season={season}
                seasons={seasons}
                fursonas={fursonas}
                run={run}
                effectiveNominationsSeasonId={effectiveNominationsSeasonId}
                onSeasonChange={changeNominationsSeason}
            />
        )
    } else if (isNewSeason || (params.seasonId && season)) {
        content = onPublish
            ? <PublishSection season={season} results={results} run={run} />
            : <SeasonDetailSection season={season} run={run} />
    } else {
        content = <SeasonsSection seasons={seasons} />
    }

    return (
        <div className="admin-shell">
            <main className="admin-main">

                {notice && <div className="admin-notice"><Check size={17} />{notice}</div>}
                {error && <div className="admin-error">{error}</div>}

                {content}
            </main>
        </div>
    )
}