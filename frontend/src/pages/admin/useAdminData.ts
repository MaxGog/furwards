import { useCallback, useEffect, useState } from 'react'
import * as api from '../../services/admin-service.ts'

interface UseAdminDataOptions {
    seasonId?: string
    needNominationsSeason: boolean
    needPublishResults: boolean
    querySeason: string | null
}

export function useAdminData({
                                 seasonId, needNominationsSeason, needPublishResults, querySeason,
                             }: UseAdminDataOptions) {
    const [seasons, setSeasons] = useState<any[]>([])
    const [season, setSeason] = useState<any>(null)
    const [fursonas, setFursonas] = useState<any[]>([])
    const [results, setResults] = useState<any[]>([])
    const [busy, setBusy] = useState(false)
    const [notice, setNotice] = useState('')
    const [error, setError] = useState('')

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

            // seasonId === 'new' — не пытаемся загрузить сезон
            if (seasonId && seasonId !== 'new') {
                setSeason(await api.adminGetSeason(seasonId))
            } else if (needNominationsSeason) {
                const targetId = querySeason ?? (seasonRows?.[0]?.id ?? null)
                if (targetId) setSeason(await api.adminGetSeason(targetId))
                else setSeason(null)
            } else {
                setSeason(null)
            }

            if (seasonId && seasonId !== 'new' && needPublishResults) {
                setResults(await api.adminVoteResults(seasonId))
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Не удалось загрузить данные')
        } finally {
            setBusy(false)
        }
    }, [seasonId, needNominationsSeason, needPublishResults, querySeason])

    useEffect(() => { void refresh() }, [refresh])

    async function run(action: () => Promise<unknown>, success: string) {
        setBusy(true); setError(''); setNotice('')
        try { await action(); setNotice(success); await refresh() }
        catch (e) { setError(e instanceof Error ? e.message : 'Операция не выполнена') }
        finally { setBusy(false) }
    }

    return { seasons, season, fursonas, results, busy, notice, error, refresh, run }
}