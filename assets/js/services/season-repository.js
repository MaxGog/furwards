import { supabase, isSupabaseConfigured } from "./supabase.js";
import { loadYearData } from "../core/data.js";

const SEASON_SELECT = `
  id, year, title, slug, description, status, voting_starts_at, voting_ends_at, results_published_at,
  categories (
    id, title, slug, description, icon, sort_order, is_active,
    nominees (
      id, nomination_note, sort_order,
      fursonas (
        id, slug, display_name, owner_name, short_bio, full_bio, avatar_url, banner_url, profile_url,
        social_links (id, platform, label, url, sort_order),
        gallery_items (id, media_type, title, description, media_url, thumbnail_url, alt_text, sort_order, is_featured)
      )
    )
  )`;

export async function getActiveSeason() {
  if (!isSupabaseConfigured) {
    const years = await (await fetch("./data/years.json")).json();
    return loadYearData(years.activeYear);
  }
  const { data, error } = await supabase.from("seasons").select(SEASON_SELECT)
    .in("status", ["nominations", "voting", "completed"]).order("year", { ascending: false }).limit(1).single();
  if (error) throw error;
  return normalizeSeason(data);
}

export async function getSeasonByYear(year) {
  if (!isSupabaseConfigured) return loadYearData(year);
  const { data, error } = await supabase.from("seasons").select(SEASON_SELECT).eq("year", year).single();
  if (error) throw error;
  return normalizeSeason(data);
}

function normalizeSeason(row) {
  return {
    id: row.id, year: row.year, title: row.title, description: row.description,
    status: row.status, votingStartsAt: row.voting_starts_at, votingEndsAt: row.voting_ends_at,
    resultsPublished: Boolean(row.results_published_at),
    categories: (row.categories || []).filter(c => c.is_active).sort((a,b) => a.sort_order-b.sort_order).map(category => ({
      id: category.id, title: category.title, subtitle: category.slug, description: category.description, icon: category.icon,
      nominees: (category.nominees || []).filter(n => n.fursonas).sort((a,b) => a.sort_order-b.sort_order).map(n => ({
        id: n.id, fursonaId: n.fursonas.id, name: n.fursonas.display_name,
        ownerName: n.fursonas.owner_name, description: n.fursonas.short_bio || n.nomination_note || "",
        fullBio: n.fursonas.full_bio, image: n.fursonas.avatar_url, banner: n.fursonas.banner_url,
        profileUrl: n.fursonas.profile_url, socialLinks: (n.fursonas.social_links || []).sort((a,b)=>a.sort_order-b.sort_order),
        gallery: (n.fursonas.gallery_items || []).sort((a,b)=>a.sort_order-b.sort_order)
      }))
    }))
  };
}
