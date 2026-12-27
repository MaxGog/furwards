import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import type { Session, User } from '@supabase/supabase-js'
import {
  isSupabaseConfigured,
  requireSupabase,
} from '../../services/supabase/client'
import { isAdmin as checkIsAdmin } from '../../services/vote-service'

type SignUpResult = {
  requiresEmailConfirmation: boolean
}

type AuthContextValue = {
  session: Session | null
  user: User | null
  isAdmin: boolean
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<SignUpResult>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    const client = requireSupabase()
    let mounted = true

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        setSession(nextSession)
        setLoading(false)
      }
    })

    client.auth.getSession().then(({ data, error }) => {
      if (!mounted) return

      if (error) {
        console.error('Failed to restore auth session:', error)
      }

      setSession(data.session)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    const user = session?.user
    if (!user) {
      setIsAdmin(false)
      return
    }

    const metaRole =
        user.app_metadata?.role ?? user.user_metadata?.role

    if (metaRole === 'admin') {
      setIsAdmin(true)
      return
    }

    if (!isSupabaseConfigured) {
      setIsAdmin(false)
      return
    }

    let alive = true
    checkIsAdmin()
        .then(allowed => {
          if (alive) setIsAdmin(Boolean(allowed))
        })
        .catch(() => {
          if (alive) setIsAdmin(false)
        })

    return () => {
      alive = false
    }
  }, [session?.user?.id])

  const value = useMemo<AuthContextValue>(
      () => ({
        session,
        user: session?.user ?? null,
        isAdmin,
        loading,

        signIn: async (email, password) => {
          const { error } = await requireSupabase().auth.signInWithPassword({
            email: email.trim(),
            password,
          })

          if (error) throw error
        },

        signUp: async (email, password) => {
          const { data, error } = await requireSupabase().auth.signUp({
            email: email.trim(),
            password,
          })

          if (error) throw error

          return {
            requiresEmailConfirmation: !data.session,
          }
        },

        signOut: async () => {
          const { error } = await requireSupabase().auth.signOut()

          if (error) throw error
          setIsAdmin(false)
        },
      }),
      [session, loading, isAdmin],
  )

  return (
      <AuthContext.Provider value={value}>
        {children}
      </AuthContext.Provider>
  )
}

export function useAuth() {
  const value = useContext(AuthContext)

  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return value
}