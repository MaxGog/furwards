import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, requireSupabase } from '../../services/supabase/client'

type AuthContextValue = { session: Session | null; user: User | null; loading: boolean; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void> }
const AuthContext = createContext<AuthContextValue | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!isSupabaseConfigured) { setLoading(false); return }
    const client = requireSupabase()
    client.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession))
    return () => listener.subscription.unsubscribe()
  }, [])
  const value = useMemo<AuthContextValue>(() => ({
    session, user: session?.user ?? null, loading,
    signIn: async (email, password) => {
      const client = requireSupabase()
      let result = await client.auth.signInWithPassword({ email, password })
      if (result.error && /invalid.*credentials/i.test(result.error.message)) result = await client.auth.signUp({ email, password })
      if (result.error) throw result.error
    },
    signOut: async () => { const { error } = await requireSupabase().auth.signOut(); if (error) throw error },
  }), [session, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error('useAuth must be used inside AuthProvider'); return value }
