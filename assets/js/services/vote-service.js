import { supabase, isSupabaseConfigured } from "./supabase.js";

export async function castVote({ seasonId, categoryId, nomineeId }) {
  if (!isSupabaseConfigured) throw new Error("Supabase ещё не настроен. Сейчас доступен только демонстрационный режим.");
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Чтобы голосовать, необходимо войти в аккаунт.");
  const { data, error } = await supabase.rpc("cast_vote", {
    p_season_id: seasonId, p_category_id: categoryId, p_nominee_id: nomineeId
  });
  if (error) throw error;
  return data;
}

export async function signInWithProvider(provider = "discord") {
  if (!isSupabaseConfigured) throw new Error("Supabase не настроен.");
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.href } });
  if (error) throw error;
}

export async function signOut() {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getMyVotes(seasonId) {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase
    .from("votes")
    .select("category_id, nominee_id")
    .eq("season_id", seasonId);
  if (error) throw error;
  return Object.fromEntries(data.map(v => [v.category_id, v.nominee_id]));
}