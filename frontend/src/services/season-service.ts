import { isSupabaseConfigured, requireSupabase } from './supabase/client'
import type { Season, SiteConfig } from '../types'

type SeasonWithVenue = Season & {
  venueUrl?: string | null
  venueName?: string | null
  venueKind?: string | null
  venueAddress?: string | null
  venueCity?: string | null
  venueCountryCode?: string | null
  ceremonyStartsAt?: string | null
  ceremonyEndsAt?: string | null
}

const SELECT = `id, year, title, slug, description, status, voting_starts_at, voting_ends_at, results_published_at,
 venue_kind, venue_name, venue_address, venue_city, venue_country_code, venue_url, ceremony_starts_at, ceremony_ends_at,
 categories (id, title, slug, description, icon, sort_order, is_active,
 nominees (id, nomination_note, sort_order, fursonas (id, slug, display_name, owner_name, short_bio, full_bio, avatar_url, banner_url, profile_url,
 social_links (id, platform, label, url, sort_order), gallery_items (id, media_type, title, description, media_url, thumbnail_url, alt_text, sort_order, is_featured))))`

export async function loadSiteConfig(): Promise<SiteConfig> {
  const response = await fetch('/data/site.json')
  if (!response.ok) throw new Error('Не удалось загрузить data/site.json')
  return await response.json() as Promise<SiteConfig>
}

async function loadFallbackSeason(): Promise<Season> {
  const yearsResponse = await fetch('/data/years.json')
  if (!yearsResponse.ok) throw new Error('Не удалось загрузить список сезонов')
  const { activeYear } = await yearsResponse.json() as { activeYear: number }
  const response = await fetch(`/data/years/${activeYear}.json`)
  if (!response.ok) throw new Error(`Не удалось загрузить сезон ${activeYear}`)
  const row = await response.json()
  return {
    ...row,
    id: String(row.year),
    title: row.title ?? `CLAY AWARDS ${row.year}`,
    categories: row.categories ?? [],
    venueUrl: row.venue_url ?? row.venueUrl ?? null,
    venueName: row.venue_name ?? row.venueName ?? null,
  } as SeasonWithVenue
}

function normalizeSeason(row: Record<string, any>): Season {
  const season: SeasonWithVenue = {
    id: row.id, year: row.year, title: row.title, description: row.description, status: row.status,
    votingStartsAt: row.voting_starts_at, votingEndsAt: row.voting_ends_at,
    resultsPublished: Boolean(row.results_published_at),
    categories: (row.categories ?? []).filter((c: any) => c.is_active).sort((a: any, b: any) => a.sort_order - b.sort_order).map((category: any) => ({
      id: category.id, title: category.title, subtitle: category.slug, description: category.description, icon: category.icon,
      nominees: (category.nominees ?? []).filter((n: any) => n.fursonas).sort((a: any, b: any) => a.sort_order - b.sort_order).map((n: any) => ({
        id: n.id, fursonaId: n.fursonas.id, name: n.fursonas.display_name, ownerName: n.fursonas.owner_name,
        description: n.fursonas.short_bio || n.nomination_note || '', fullBio: n.fursonas.full_bio,
        image: n.fursonas.avatar_url, banner: n.fursonas.banner_url, profileUrl: n.fursonas.profile_url,
        socialLinks: n.fursonas.social_links ?? [], gallery: n.fursonas.gallery_items ?? [],
      })),
    })),
    venueKind: row.venue_kind,
    venueName: row.venue_name,
    venueAddress: row.venue_address,
    venueCity: row.venue_city,
    venueCountryCode: row.venue_country_code,
    venueUrl: row.venue_url,
    ceremonyStartsAt: row.ceremony_starts_at,
    ceremonyEndsAt: row.ceremony_ends_at,
  }
  return season
}

export async function getActiveSeason(): Promise<Season> {
  if (!isSupabaseConfigured) return loadFallbackSeason()
  const { data, error } = await requireSupabase().from('seasons').select(SELECT)
      .in('status', ['nominations', 'voting', 'completed']).order('year', { ascending: false }).limit(1).single()
  if (error) throw error
  return normalizeSeason(data)
}

export async function getSeasonByYear(year: number): Promise<Season> {
  if (!isSupabaseConfigured) {
    const response = await fetch(`/data/years/${year}.json`)
    if (!response.ok) throw new Error(`Сезон ${year} не найден`)
    const row = await response.json()
    return {
      ...row,
      id: String(row.year),
      title: row.title ?? `CLAY AWARDS ${row.year}`,
      venueUrl: row.venue_url ?? row.venueUrl ?? null,
      venueName: row.venue_name ?? row.venueName ?? null,
    } as SeasonWithVenue
  }
  const { data, error } = await requireSupabase().from('seasons').select(SELECT).eq('year', year).single()
  if (error) throw error
  return normalizeSeason(data)
}