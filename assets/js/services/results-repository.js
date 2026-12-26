import { supabase, isSupabaseConfigured } from "./supabase.js";

export async function getPublicResults(seasonId) {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase
        .from("public_vote_results")
        .select("category_id, nominee_id, vote_count")
        .eq("season_id", seasonId);
    if (error) throw error;
    return data;
}

export async function isResultsPublished(seasonId) {
    if (!isSupabaseConfigured) return false;
    const { data, error } = await supabase
        .from("seasons")
        .select("status, results_published_at")
        .eq("id", seasonId)
        .maybeSingle();
    if (error) throw error;
    return Boolean(data?.results_published_at) &&
        ["completed", "archived"].includes(data?.status);
}