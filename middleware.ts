import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

// ログインを長持ちさせる処理（Supabase の通行証の作り直しと保存）。
//
// Supabase のログインは、1時間で切れる通行証と、作り直すための券でできている。
// サーバーの画面（Server Component）はCookieを書けないので、ここがなければ、
// 1時間を過ぎると画面を開くたびに作り直しを頼み直すことになり、遅くなるうえ、
// Supabase の「送り元の IP ごとの回数の上限」（全員の分が Vercel から送られる）に届くおそれがある。
// ここで一人1時間に1回だけ作り直し、Cookieに保存し直す。
//
// ログインしているかどうかの判断と、ログイン画面への移動は、これまでどおり各画面で行う。
// 以前の middleware は Edge で動かそうとしてエラーになったため、Node.js で動かす。
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          // このあとの画面が作り直した通行証を使えるように、届いたリクエストにも入れる
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // 通行証が切れていれば作り直す（切れていなければ通信しない）。
  // 本人かどうかの確認は、各画面の getUser() が行う。
  await supabase.auth.getSession()

  return response
}

export const config = {
  runtime: 'nodejs',
  matcher: [
    // 画像などのファイル、ログインの途中の処理、定期実行は除く
    '/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest|api/auth|api/cron|auth/|.*\\.(?:png|jpg|jpeg|svg|ico|webmanifest)$).*)',
  ],
}
