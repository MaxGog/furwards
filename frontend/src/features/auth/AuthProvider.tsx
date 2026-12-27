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

type SignUpResult = {
  requiresEmailConfirmation: boolean
}

type AuthContextValue = {
  session: Session | null
  user: User | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<SignUpResult>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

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

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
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
      },
    }),
    [session, loading],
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