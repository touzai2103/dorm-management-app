import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function OnboardingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <div className="min-h-screen bg-[#a9b4ba] flex items-center justify-center px-4 animate-page-in">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <h1 className="text-xl font-bold text-gray-900">はじめまして</h1>
          <p className="mt-2 text-sm text-gray-700">あてはまるほうを選んでください</p>
        </div>
        {/* 先生が「自分は寮生ではない」と管理画面の申請を選んでしまうため、ボタンに「先生」と書き、管理画面のほうは使う人を限って書く */}
        <div className="space-y-3">
          <Link
            href="/register"
            className="block w-full bg-blue-600 text-white rounded-xl px-4 py-4 text-center hover:bg-blue-700 active:bg-blue-800 transition-colors"
          >
            <span className="block text-base font-bold">寮生・先生として登録する</span>
            <span className="block mt-1 text-sm">食事の申告などをする方は、こちらです</span>
          </Link>
          <Link
            href="/onboarding/staff"
            className="block w-full bg-white border border-gray-200 text-gray-700 rounded-xl px-4 py-4 text-center hover:bg-gray-50 active:bg-gray-100 transition-colors"
          >
            <span className="block text-sm font-medium">管理画面を使う申請をする</span>
            <span className="block mt-1 text-xs text-gray-500">全員の食事の数などを管理する担当の方だけ（承認が必要です）</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
