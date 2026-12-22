import { supabase, isSupabaseConfigured } from "./supabase.js";

function requireClient() {
  if (!isSupabaseConfigured) throw new Error("Supabase не настроен.");
}

export async function createCategory({ seasonId, title, slug, description = "", icon = "✦", sortOrder = 0 }) {
  requireClient();
  const { data, error } = await supabase.from("categories").insert({
    season_id: seasonId, title, slug, description, icon, sort_order: sortOrder
  }).select().single();
  if (error) throw error;
  return data;
}

export async function createFursona(profile) {
  requireClient();
  const { data, error } = await supabase.from("fursonas").insert(profile).select().single();
  if (error) throw error;
  return data;
}

export async function addSocialLink({ fursonaId, platform, label, url, sortOrder = 0 }) {
  requireClient();
  const { data, error } = await supabase.from("social_links").insert({
    fursona_id: fursonaId, platform, label, url, sort_order: sortOrder
  }).select().single();
  if (error) throw error;
  return data;
}

export async function addGalleryItem({ fursonaId, mediaType = "image", title, description, mediaUrl, thumbnailUrl, altText, sortOrder = 0 }) {
  requireClient();
  const { data, error } = await supabase.from("gallery_items").insert({
    fursona_id: fursonaId, media_type: mediaType, title, description,
    media_url: mediaUrl, thumbnail_url: thumbnailUrl, alt_text: altText, sort_order: sortOrder
  }).select().single();
  if (error) throw error;
  return data;
}

export async function nominateFursona({ seasonId, categoryId, fursonaId, note = "", sortOrder = 0, approved = false }) {
  requireClient();
  const { data, error } = await supabase.from("nominees").insert({
    season_id: seasonId, category_id: categoryId, fursona_id: fursonaId,
    nomination_note: note, sort_order: sortOrder, is_approved: approved
  }).select().single();
  if (error) throw error;
  return data;
}
