'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!

export async function signInWithGoogle() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${siteUrl}/auth/callback`,
    },
  })

  if (error) {
    redirect('/login?error=oauth_error')
  }

  if (data.url) {
    redirect(data.url)
  }
}

export async function signOut() {
  const supabase = await createClient()
  // この端末だけログアウトする（初期設定の global だと、ほかの端末のログインもすべて消える）
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/login')
}
