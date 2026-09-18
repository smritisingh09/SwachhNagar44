import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

export type UserRole = 'citizen' | 'officer' | 'worker'

export type CurrentProfile = {
  id: string
  full_name: string
  email: string
  role: UserRole
}

export async function loadCurrentProfile(session: Session | null): Promise<CurrentProfile | null> {
  if (!supabase || !session) return null

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, role')
    .eq('id', session.user.id)
    .maybeSingle()

  if (error) throw error
  return data as CurrentProfile | null
}

export function roleHome(role: UserRole | undefined): string {
  if (role === 'officer') return '/officer/dashboard'
  if (role === 'worker') return '/worker/dashboard'
  return '/citizen/report'
}
