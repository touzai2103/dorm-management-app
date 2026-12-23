'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { restoreStudent } from '@/app/actions/admin'
import InlineConfirmButton from '@/app/components/InlineConfirmButton'

export default function RestoreStudentButton({
  studentId,
  studentName,
}: {
  studentId: string
  studentName: string
}) {
  const router = useAppRouter()
  const [error, setError] = useState<string | null>(null)
  const [restoring, startRestore] = useTransition()

  return (
    <div className="border-t border-gray-100 pt-4 space-y-2">
      <InlineConfirmButton
        label="在籍に戻す"
        pendingLabel="戻しています..."
        pending={restoring}
        variant="primary"
        steps={[
          {
            title: '在籍に戻す',
            message: `「${studentName}」を在籍中の生徒に戻しますか？\n戻した後、本人が前と同じLINEアカウントでログインすると、元のデータに紐づけ直されます（別のLINEアカウントの場合は、新規登録画面で同じ氏名・電話番号を入力すると紐づけ直されます）。`,
            confirmLabel: '在籍に戻す',
          },
        ]}
        onConfirm={() => {
          setError(null)
          startRestore(async () => {
            const result = await restoreStudent(studentId)
            if (result?.error) {
              setError(result.error)
              return
            }
            router.refresh()
          })
        }}
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
