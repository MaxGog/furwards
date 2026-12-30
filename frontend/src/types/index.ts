export type VoteMap = Record<string, string>
export type SeasonStatus = 'draft' | 'nominations' | 'voting' | 'completed' | 'archived'

export interface Nominee {
  id: string
  fursonaId?: string
  name: string
  ownerName?: string | null
  description?: string | null
  fullBio?: string | null
  image?: string | null
  banner?: string | null
  profileUrl?: string | null
  socialLinks?: Array<{ id: string; platform: string; label: string; url: string }>
  gallery?: Array<{ id: string; media_type: string; title?: string; media_url: string; thumbnail_url?: string }>
}
export interface Category {
  id: string
  title: string
  subtitle?: string
  description?: string | null
  icon?: string | null
  nominees: Nominee[]
}
export interface Season {
  id: string
  year: number
  title: string
  description?: string | null
  status: SeasonStatus
  votingStartsAt?: string | null
  votingEndsAt?: string | null
  resultsPublished?: boolean
  categories: Category[]
  sponsor?: { name: string; image: string; imageAlt?: string }
}
export interface SiteConfig {
  brand: string
  tagline: string
  heroTitle: string
  heroAccent: string
  aboutTitle: string
  about: string
  footerNote: string
  credits: Array<{ role: string; name: string; url?: string, avatar?: string }>
}
