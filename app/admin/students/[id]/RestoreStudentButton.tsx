'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { restoreStudent } from '@/app/actions/admin'
import { Modal, type ModalConfig } from './StudentEditForm'

export default function RestoreStudentButton({
  studentId,
  studentName,
}: {
  studentId: string
  studentName: string
}) {
  const router = useRouter()
  const [modal, setModal] = useState<ModalConfig | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [restoring, startRestore] = useTransition()

  function handleClick() {
    setModal({
      title: '在籍に戻す',
      message: `「${studentName}」を在籍中の生徒に戻しますか？\n戻した後、本人がもう一度ログインして新規登録画面で同じ氏名・電話番号を入力すると、元のデータに紐づけ直されます。`,
      confirmLabel: '在籍に戻す',
      onConfirm: () => {
        setError(null)
        startRestore(async () => {
          const result = await restoreStudent(studentId)
          if (result?.error) {
            setError(result.error)
            return
          }
          router.refresh()
        })
      },
    })
  }

  return (
    <div className="border-t border-gray-100 pt-4 space-y-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={restoring}
        className="w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-medium hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
      >
        {restoring ? '戻しています...' : '在籍に戻す'}
      </button>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {modal && <Modal config={modal} onClose={() => setModal(null)} />}
    </div>
  )
}
