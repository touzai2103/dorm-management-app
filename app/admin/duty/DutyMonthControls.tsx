'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import InlineConfirmButton from '@/app/components/InlineConfirmButton'
import { setDutyMonthClosed } from '@/app/actions/duty'
import { formatMonth } from '@/utils/duty/dates'

// 月の「締める」「締めを外す」（管理者だけ）
export default function DutyMonthControls({ month, closed, missingCount }: { month: string; closed: boolean; missingCount: number }) {
  const router = useAppRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function run(next: boolean) {
    setError(null)
    start(async () => {
      const result = await setDutyMonthClosed(month, next)
      if (!result.ok) setError(result.message)
      router.refresh()
    })
  }

  return (
    <div className="space-y-2">
      {closed ? (
        <InlineConfirmButton
          label="締めを外す"
          pendingLabel="外しています…"
          pending={pending}
          variant="primary"
          steps={[{
            title: `${formatMonth(month)}の締めを外しますか？`,
            message: '外すと、記録できる期間内であれば先生の画面からまた記録・取り消しができるようになります。',
            confirmLabel: '締めを外す',
          }]}
          onConfirm={() => run(false)}
        />
      ) : (
        <InlineConfirmButton
          label={`${formatMonth(month)}を締める`}
          pendingLabel="締めています…"
          pending={pending}
          variant="primary"
          steps={[{
            title: `${formatMonth(month)}を締めますか？`,
            message: `${missingCount > 0 ? `未記録が${missingCount}件残っています。このまま締めると、その分は集計にも謝礼にも入りません。\n\n` : ''}締めると、先生の画面からこの月の記録・取り消しができなくなります。管理者は締めたあとも直せます（変更履歴に残ります）。`,
            confirmLabel: missingCount > 0 ? 'このまま締める' : '締める',
          }]}
          onConfirm={() => run(true)}
        />
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
