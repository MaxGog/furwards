import { ArrowUpRight, Check, UserRound } from 'lucide-react'
import type { Nominee } from '../../types'
import './NomineeCard.css'

type NomineeCardProps = {
  nominee: Nominee
  index: number
  voted: boolean
  locked: boolean
  busy: boolean
  onVote: () => void
}

export function NomineeCard({
                              nominee,
                              voted,
                              locked,
                              onVote,
                              busy,
                            }: NomineeCardProps) {
  return (
      <article className={`nominee-card ${voted ? 'is-voted' : ''}`}>
        <div className="nominee-image">
          {nominee.image ? (
              <img
                  src={nominee.image}
                  alt={nominee.name}
                  loading="lazy"
                  onError={e => {
                    e.currentTarget.style.display = 'none'
                  }}
              />
          ) : (
              <UserRound size={42} />
          )}
        </div>

        <div className="nominee-info">
          {/* <div className="eyebrow">УЧАСТНИК</div>  ← удалено */}
          <h3>{nominee.name}</h3>

          {nominee.ownerName && (
              <p className="nominee-owner">{nominee.ownerName}</p>
          )}

          {nominee.description && (
              <p className="nominee-description">{nominee.description}</p>
          )}

          {nominee.profileUrl && (
              <a
                  className="text-link"
                  href={nominee.profileUrl}
                  target="_blank"
                  rel="noreferrer"
              >
                Профиль <ArrowUpRight size={14} />
              </a>
          )}

          <button
              className={`button nominee-vote ${voted ? 'button-success' : 'button-outline'}`}
              disabled={locked || busy}
              onClick={onVote}
          >
            {voted ? (
                <>
                  <Check size={16} /> Голос учтён
                </>
            ) : busy ? (
                'Отправляем…'
            ) : locked ? (
                'Голос закрыт'
            ) : (
                <>
                  Голосовать <ArrowUpRight size={16} />
                </>
            )}
          </button>
        </div>
      </article>
  )
}