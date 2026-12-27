import { useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { useAuth } from './AuthProvider'
import './AuthDialog.css'

type AuthMode = 'login' | 'register'

export function AuthDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { signIn, signUp } = useAuth()

  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  if (!open) return null

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
    setSuccess('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setBusy(true)
    setError('')
    setSuccess('')

    try {
      if (mode === 'login') {
        await signIn(email, password)
        onClose()
      } else {
        const result = await signUp(email, password)

        if (result.requiresEmailConfirmation) {
          setSuccess(
            'Аккаунт создан! Проверьте электронную почту и перейдите по ссылке подтверждения.',
          )
        } else {
          setSuccess('Аккаунт успешно создан!')
          onClose()
        }
      }
    } catch (e) {
      const message =
        e instanceof Error ? e.message : 'Произошла неизвестная ошибка'

      setError(message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose()
        }
      }}
    >
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
      >
        <button
          className="icon-button modal-close"
          onClick={onClose}
          aria-label="Закрыть"
          disabled={busy}
          type="button"
        >
          <X />
        </button>

        <span className="eyebrow">АККАУНТ СООБЩЕСТВА</span>

        <h2 id="auth-title">
          {mode === 'login' ? 'С возвращением' : 'Добро пожаловать'}
        </h2>

        <p>
          {mode === 'login'
            ? 'Войдите, чтобы сохранить свой голос.'
            : 'Создайте аккаунт, чтобы участвовать в голосовании.'}
        </p>

        <form onSubmit={submit}>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </label>

          <label>
            Пароль
            <input
              type="password"
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Не менее 6 символов"
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {success && (
            <p className="form-success" role="status">
              {success}
            </p>
          )}

          <button
            className="button button-primary button-full"
            disabled={busy}
            type="submit"
          >
            {busy
              ? 'Подождите…'
              : mode === 'login'
                ? 'Войти'
                : 'Создать аккаунт'}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'login' ? (
            <small>
              Ещё нет аккаунта?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                disabled={busy}
              >
                Зарегистрироваться
              </button>
            </small>
          ) : (
            <small>
              Уже есть аккаунт?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                disabled={busy}
              >
                Войти
              </button>
            </small>
          )}
        </div>
      </section>
    </div>
  )
}