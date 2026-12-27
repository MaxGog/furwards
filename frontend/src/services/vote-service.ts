import { isSupabaseConfigured, requireSupabase } from './supabase/client'
import type { VoteMap } from '../types'

export async function getMyVotes(seasonId: string): Promise<VoteMap> {
  if (!isSupabaseConfigured) return {}
  const { data, error } = await requireSupabase().from('votes').select('category_id, nominee_id').eq('season_id', seasonId)
  if (error) throw error
  return Object.fromEntries((data ?? []).map((vote) => [vote.category_id, vote.nominee_id]))
}
export async function castVote(input: { seasonId: string; categoryId: string; nomineeId: string }) {
  const { data, error } = await requireSupabase().rpc('cast_vote', {
    p_season_id: input.seasonId, p_category_id: input.categoryId, p_nominee_id: input.nomineeId,
  })
  if (error) throw error
  return data
}
export async function isAdmin() {
  const { data, error } = await requireSupabase().rpc('is_admin')
  if (error) throw error
  return Boolean(data)
}
