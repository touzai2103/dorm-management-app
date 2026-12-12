import { NextRequest, NextResponse } from 'next/server'
import { RETRY_COOKIE, setRetryCookie, startLineLogin } from '@/utils/lineLogin'

export async function GET(request: NextRequest) {
  // retry=1：別のブラウザに戻ってきたため、コールバックから自動でやり直したとき
  const isRetry = request.nextUrl.searchParams.get('retry') === '1'

  const { url, applyCookies } = await startLineLogin()
  const response = NextResponse.redirect(url)
  applyCookies(response)
  if (isRetry) {
    // やり直しは1回だけ（失敗が続いても行ったり来たりしないように）
    setRetryCookie(response)
  } else {
    response.cookies.delete(RETRY_COOKIE)
  }
  return response
}
