import { isSupabaseConfigured, requireSupabase } from './supabase/client'
export interface PublicVoteResult { category_id: string; nominee_id: string; vote_count: number }
export async function isResultsPublished(seasonId: string) {
  if (!isSupabaseConfigured) return false
  const { data, error } = await requireSupabase().from('seasons').select('status, results_published_at').eq('id', seasonId).maybeSingle()
  if (error) throw error
  return Boolean(data?.results_published_at) && ['completed', 'archived'].includes(data?.status ?? '')
}
export async function getPublicResults(seasonId: string): Promise<PublicVoteResult[]> {
  if (!isSupabaseConfigured) return []
  const { data, error } = await requireSupabase().from('public_vote_results').select('category_id, nominee_id, vote_count').eq('season_id', seasonId)
  if (error) throw error
  return (data ?? []) as PublicVoteResult[]
}
