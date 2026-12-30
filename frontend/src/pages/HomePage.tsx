import { useEffect, useState } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import { getActiveSeason, loadSiteConfig } from '../services/season-service'
import { getMyVotes, castVote } from '../services/vote-service'
import { isSupabaseConfigured } from '../services/supabase/client'
import { useAuth } from '../features/auth/AuthProvider'
import { NomineeCard } from '../features/nominees/NomineeCard'
import type { Season, SiteConfig, VoteMap } from '../types'
import './HomeHero.css'
import './HomeNominations.css'
import './HomeAbout.css'

type SeasonWithVenue = Season & { venueUrl?: string | null; venueName?: string | null }
type VotingState = 'voting' | 'ended' | 'nominations' | 'published' | 'archived'

const VOTING_LABELS: Record<VotingState, string> = {
  voting: 'Голосование идёт',
  ended: 'Голосование завершено',
  nominations: 'Сбор номинаций',
  published: 'Результаты опубликованы',
  archived: 'Архив',
}

function getVotingState(season: Season): VotingState {
  if (season.resultsPublished) return 'published'
  if (season.status === 'archived') return 'ended'
  if (season.status === 'nominations' || season.status === 'draft') return 'nominations'
  if (season.status === 'voting') {
    const now = Date.now()
    if (season.votingEndsAt && now >= new Date(season.votingEndsAt).getTime()) return 'ended'
    return 'voting'
  }
  return 'ended'
}

export function HomePage() {
  const [season, setSeason] = useState<Season | null>(null)
  const [config, setConfig] = useState<SiteConfig | null>(null)
  const [votes, setVotes] = useState<VoteMap>({})
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const { user } = useAuth()

  useEffect(() => {
    let alive = true
    Promise.all([loadSiteConfig(), getActiveSeason()])
        .then(([site, current]) => {
          if (alive) {
            setConfig(site)
            setSeason(current)
          }
        })
        .catch(e => {
          if (alive) setError(e instanceof Error ? e.message : 'Не удалось загрузить сайт')
        })
        .finally(() => {
          if (alive) setLoading(false)
        })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!season) return
    let alive = true
    getMyVotes(season.id)
        .then(nextVotes => {
          if (alive) setVotes(nextVotes)
        })
        .catch(() => {
          if (alive && !user) setVotes({})
        })
    return () => {
      alive = false
    }
  }, [season?.id, user?.id])

  async function vote(categoryId: string, nomineeId: string, name: string) {
    if (!user) {
      setMessage('Войдите в аккаунт, чтобы проголосовать.')
      return
    }
    if (!season || votes[categoryId] || pending) return
    setPending(nomineeId)
    setMessage('')
    try {
      await castVote({ seasonId: season.id, categoryId, nomineeId })
      setVotes(old => ({ ...old, [categoryId]: nomineeId }))
      setMessage(`Ваш голос за «${name}» учтён.`)
    } catch (e) {
      setMessage(voteError(e))
    } finally {
      setPending(null)
    }
  }

  if (loading) {
    return (
        <div className="page-state">
          <span className="spinner" />
          Загружаем Furwards…
        </div>
    )
  }

  if (error || !season || !config) {
    return (
        <div className="page-state page-error">
          <h1>Не удалось загрузить сайт</h1>
          <p>{error}</p>
          <p>Проверьте настройки Supabase</p>
        </div>
    )
  }

  const selected = season.categories.find(c => c.id === activeCategory)
  const votingState = getVotingState(season)
  const sv = season as SeasonWithVenue
  const venueUrl = sv.venueUrl ?? null
  const resultsPublished = Boolean(season.resultsPublished)

  return (
      <>
        <section className="hero-section" id="home">
          <div className="hero-pattern" aria-hidden="true" />
          <div className="hero-watermark" aria-hidden="true">
            {season.title || season.year}
          </div>

          <div className="hero-content">
            <div className={`hero-status hero-status-${votingState}`}>
              <span className="status-dot" />
              {VOTING_LABELS[votingState]}
            </div>

            <p className="hero-year">{season.year}</p>

            <h1>
              {config.heroTitle}
              <br />
              <em>{config.heroAccent}</em>
            </h1>
            <p className="hero-description">{season.description}</p>

            <div className="hero-buttons">
              {resultsPublished ? (
                  <>
                    <Link className="button button-primary" to="/results">
                      Смотреть результаты <ArrowUpRight size={16} />
                    </Link>
                    <Link className="button button-ghost" to="/#nominations">
                      Выбрать номинацию <ArrowDownRight size={17} />
                    </Link>
                  </>
              ) : (
                  <>
                    <Link className="button button-primary" to="/#nominations">
                      Выбрать номинацию <ArrowDownRight size={17} />
                    </Link>
                    <Link className="button button-ghost" to="/results">
                      Смотреть результаты <ArrowUpRight size={16} />
                    </Link>
                  </>
              )}
              {venueUrl && (
                  <a className="button button-ghost" href={venueUrl} target="_blank" rel="noreferrer">
                    Перейти на площадку <ArrowUpRight size={16} />
                  </a>
              )}
            </div>

            <div className="hero-stats">
              <div>
                <strong>{season.year}</strong>
                <span>СЕЗОН</span>
              </div>
              <div>
                <strong>{season.categories.length}</strong>
                <span>НОМИНАЦИЙ</span>
              </div>
              <div>
                <strong>1</strong>
                <span>ГОЛОС В КАЖДОЙ</span>
              </div>
            </div>
          </div>

          <div className="hero-stamp">
            <Icon icon="mdi:shark" width={20} height={20} />
            <span>
            MADE BY
            <br />
            MAX UPSHUR
          </span>
          </div>
        </section>

        <section className="section nominations-section" id="nominations">
          <div className="section-heading">
            <div>
              <h2>
                Выбери своего
                <br />
                <em>фаворита</em>
              </h2>
            </div>
            <p>Открой номинацию, познакомься с участниками и поддержи того, кто этого заслуживает</p>
          </div>

          {message && (
              <div className="notice" role="status">
                {message}
              </div>
          )}

          <div className="category-grid">
            {season.categories.map(category => (
                <button
                    key={category.id}
                    className={`category-card ${activeCategory === category.id ? 'is-active' : ''}`}
                    onClick={() => setActiveCategory(activeCategory === category.id ? null : category.id)}
                >
                  <span className="category-icon">{category.icon || '✳'}</span>
                  <span className="category-title">{category.title}</span>
                  <span className="category-description">
                {category.description || 'Участники сообщества'}
              </span>
                  <span className="category-bottom">
                <ArrowUpRight size={17} />
              </span>
                </button>
            ))}
          </div>

          {selected && (
              <section className="nominees-section" aria-live="polite">
                <div className="nominees-title">
                  <h3>{selected.title}</h3>
                </div>
                {selected.nominees.length ? (
                    <div className="nominee-grid">
                      {selected.nominees.map((nominee, index) => (
                          <NomineeCard
                              key={nominee.id}
                              nominee={nominee}
                              index={index}
                              voted={votes[selected.id] === nominee.id}
                              locked={
                                  Boolean(votes[selected.id]) ||
                                  !isSupabaseConfigured ||
                                  season.status !== 'voting'
                              }
                              busy={pending === nominee.id}
                              onVote={() => void vote(selected.id, nominee.id, nominee.name)}
                          />
                      ))}
                    </div>
                ) : (
                    <p className="empty-state">В этой номинации пока нет участников.</p>
                )}
              </section>
          )}
        </section>

        <section className="section about-section" id="about">
          <div className="about-copy">
            <h2>{config.aboutTitle}</h2>
            <p>{config.about}</p>
          </div>
          <div className="credits-card">
            <span className="eyebrow">ЛЮДИ ЗА ПРОЕКТОМ</span>
            {config.credits.map(person => (
                <div className="credit-row" key={`${person.role}-${person.name}`}>
                  <div className="credit-avatar">
                    {person.avatar ? (
                        <img src={person.avatar} alt={person.name} loading="lazy" />
                    ) : (
                        person.name.charAt(0)
                    )}
                  </div>
                  <div className="credit-meta">
                    <span className="credit-role">{person.role}</span>
                    {person.url ? (
                        <a
                            className="credit-name"
                            href={person.url}
                            target="_blank"
                            rel="noreferrer"
                        >
                          {person.name} <ArrowUpRight size={14} />
                        </a>
                    ) : (
                        <span className="credit-name">{person.name}</span>
                    )}
                  </div>
                </div>
            ))}
          </div>
          {season.sponsor && (
              <div className="sponsor-card">
                <div>
                  <span className="eyebrow">ПАРТНЁР СЕЗОНА</span>
                  <h3>{season.sponsor.name}</h3>
                </div>
                <img src={season.sponsor.image} alt={season.sponsor.imageAlt || season.sponsor.name} />
              </div>
          )}
        </section>
      </>
  )
}

function voteError(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  if (/Authentication required|permission denied|необходимо войти/i.test(message)) {
    return 'Войдите, чтобы проголосовать.'
  }
  if (/already voted/i.test(message)) return 'Вы уже голосовали в этой категории.'
  if (/Voting is not open/i.test(message)) return 'Голосование сейчас не открыто.'
  if (/Voting has ended/i.test(message)) return 'Голосование уже завершилось.'
  return 'Не удалось отправить голос. Попробуйте ещё раз.'
}