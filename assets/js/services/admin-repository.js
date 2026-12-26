import { supabase, isSupabaseConfigured } from "./supabase.js";

function requireClient() {
  if (!isSupabaseConfigured) throw new Error("Supabase не настроен.");
}

export async function adminListSeasons() {
  requireClient();
  const { data, error } = await supabase.rpc("admin_list_seasons");
  if (error) throw error;
  return data;
}

export async function adminGetSeason(seasonId) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_get_season", {
    p_season_id: seasonId
  });
  if (error) throw error;
  return data;
}

export async function adminListFursonas(search = null) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_list_fursonas", {
    p_search: search
  });
  if (error) throw error;
  return data;
}

export async function adminCreateSeason({ year, title, slug, description = null, status = "draft" }) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_create_season", {
    p_year: year,
    p_title: title,
    p_slug: slug,
    p_description: description,
    p_status: status
  });
  if (error) throw error;
  return data;
}

export async function adminUpdateSeason(seasonId, patch) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_update_season", {
    p_season_id: seasonId,
    p_title: patch.title,
    p_description: patch.description ?? null,
    p_status: patch.status,
    p_voting_starts_at: patch.voting_starts_at ?? null,
    p_voting_ends_at: patch.voting_ends_at ?? null,
    p_venue_kind: patch.venue_kind ?? null,
    p_venue_name: patch.venue_name ?? null,
    p_venue_address: patch.venue_address ?? null,
    p_venue_city: patch.venue_city ?? null,
    p_venue_country_code: patch.venue_country_code ?? null,
    p_venue_url: patch.venue_url ?? null,
    p_ceremony_starts_at: patch.ceremony_starts_at ?? null,
    p_ceremony_ends_at: patch.ceremony_ends_at ?? null
  });
  if (error) throw error;
  return data;
}

export async function adminCreateCategory({
  seasonId, title, slug, description = null, icon = null, bannerUrl = null, sortOrder = 0
}) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_create_category", {
    p_season_id: seasonId,
    p_title: title,
    p_slug: slug,
    p_description: description,
    p_icon: icon,
    p_banner_url: bannerUrl,
    p_sort_order: sortOrder
  });
  if (error) throw error;
  return data;
}

export async function adminUpdateCategory(categoryId, patch) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_update_category", {
    p_category_id: categoryId,
    p_title: patch.title,
    p_description: patch.description ?? null,
    p_icon: patch.icon ?? null,
    p_banner_url: patch.banner_url ?? null,
    p_sort_order: patch.sort_order,
    p_is_active: patch.is_active
  });
  if (error) throw error;
  return data;
}

export async function adminAddNominee({
  seasonId, categoryId, fursonaId, sortOrder = 0, nominationNote = null
}) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_add_nominee", {
    p_season_id: seasonId,
    p_category_id: categoryId,
    p_fursona_id: fursonaId,
    p_sort_order: sortOrder,
    p_nomination_note: nominationNote
  });
  if (error) throw error;
  return data;
}

export async function adminSetNomineeApproved(nomineeId, approved) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_set_nominee_approved", {
    p_nominee_id: nomineeId,
    p_approved: approved
  });
  if (error) throw error;
  return data;
}

export async function adminDeleteNominee(nomineeId) {
  requireClient();
  const { error } = await supabase.rpc("admin_delete_nominee", {
    p_nominee_id: nomineeId
  });
  if (error) throw error;
}

export async function adminCreateFursona({
  slug, displayName, ownerName = null, shortBio = null, fullBio = null,
  avatarUrl = null, bannerUrl = null, profileUrl = null
}) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_create_fursona", {
    p_slug: slug,
    p_display_name: displayName,
    p_owner_name: ownerName,
    p_short_bio: shortBio,
    p_full_bio: fullBio,
    p_avatar_url: avatarUrl,
    p_banner_url: bannerUrl,
    p_profile_url: profileUrl
  });
  if (error) throw error;
  return data;
}

export async function adminUpdateFursona(fursonaId, patch) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_update_fursona", {
    p_fursona_id: fursonaId,
    p_display_name: patch.display_name,
    p_owner_name: patch.owner_name ?? null,
    p_short_bio: patch.short_bio ?? null,
    p_full_bio: patch.full_bio ?? null,
    p_avatar_url: patch.avatar_url ?? null,
    p_banner_url: patch.banner_url ?? null,
    p_profile_url: patch.profile_url ?? null
  });
  if (error) throw error;
  return data;
}

export async function adminVoteResults(seasonId = null) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_vote_results", {
    p_season_id: seasonId
  });
  if (error) throw error;
  return data;
}

export async function adminPublishSeason(seasonId) {
  requireClient();
  const { data, error } = await supabase.rpc("publish_season_results", {
    p_season_id: seasonId
  });
  if (error) throw error;
  return data;
}

export async function adminOpenVoting(seasonId, durationDays = 7) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_open_voting", {
    p_season_id: seasonId,
    p_duration_days: durationDays
  });
  if (error) throw error;
  return data;
}

export async function adminCloseVoting(seasonId) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_close_voting", {
    p_season_id: seasonId
  });
  if (error) throw error;
  return data;
}

export async function adminArchiveSeason(seasonId) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_archive_season", {
    p_season_id: seasonId
  });
  if (error) throw error;
  return data;
}

export async function adminUnpublishResults(seasonId) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_unpublish_results", {
    p_season_id: seasonId
  });
  if (error) throw error;
  return data;
}

export async function adminGetFursonaParticipation(fursonaId) {
  requireClient();
  const { data, error } = await supabase.rpc("admin_get_fursona_participation", {
    p_fursona_id: fursonaId
  });
  if (error) throw error;
  return data;
}