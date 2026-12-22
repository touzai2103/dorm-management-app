'use client'

import { useState, useTransition } from 'react'
import { useAppRouter } from '@/app/components/useAppRouter'
import { saveBentoOrder } from '@/app/actions/bentoOrder'

export type MenuCard = { id: string; name: string; price: number; unavailable?: boolean }

const MAX_QUANTITY = 10

function yen(n: number): string {
  return `¥${n.toLocaleString('ja-JP')}`
}

export default function BentoOrderForm({
  menu,
  initialQuantities,
  hasOrder,
  isOpen,
}: {
  menu: MenuCard[]
  initialQuantities: Record<string, number>
  hasOrder: boolean
  isOpen: boolean
}) {
  const router = useAppRouter()
  const [quantities, setQuantities] = useState<Record<string, number>>(initialQuantities)
  const [unavailable, setUnavailable] = useState<Set<string>>(
    new Set(menu.filter(m => m.unavailable).map(m => m.id)),
  )
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [pending, start] = useTransition()
  // 押したときの動き（食事のトグルと同じ考え方）。開いた直後は動かさず、押した回数が1以上のときだけ動かす
  const [bumps, setBumps] = useState<Record<string, number>>({})
  const [totalBump, setTotalBump] = useState(0)
  // 数字が増えたか減ったか（増えたら下から、減ったら上から入ってくる）
  const [directions, setDirections] = useState<Record<string, 'up' | 'down'>>({})
  const [totalDirection, setTotalDirection] = useState<'up' | 'down'>('up')
  const [messageBump, setMessageBump] = useState(0)

  const total = menu.reduce((sum, m) => sum + (quantities[m.id] ?? 0) * m.price, 0)
  const count = Object.values(quantities).reduce((a, b) => a + b, 0)
  const changed = menu.some(m => (quantities[m.id] ?? 0) !== (initialQuantities[m.id] ?? 0))
  const disabled = !isOpen || pending

  function setQuantity(id: string, q: number) {
    setMessage(null)
    setQuantities(prev => ({ ...prev, [id]: Math.max(0, Math.min(MAX_QUANTITY, q)) }))
    const dir = q > (quantities[id] ?? 0) ? 'up' : 'down'
    setDirections(prev => ({ ...prev, [id]: dir }))
    setTotalDirection(dir)
    setBumps(prev => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }))
    setTotalBump(b => b + 1)
  }

  function submit(items: Record<string, number>, successText: string) {
    setMessage(null)
    start(async () => {
      let result: Awaited<ReturnType<typeof saveBentoOrder>>
      try {
        result = await saveBentoOrder(
          Object.entries(items).map(([menuId, quantity]) => ({ menuId, quantity })),
        )
      } catch {
        // 電波が悪いなどでサーバーとやりとりできなかった。送った内容が届いたかどうかはわからないので、
        // 開き直して今の注文内容を確かめてもらう
        setMessageBump(b => b + 1)
        setMessage({
          type: 'error',
          text: '通信できませんでした。電波の良いところで画面を開き直し、注文内容を確認してください。',
        })
        return
      }
      if (!result.ok) {
        if (result.unavailableMenuIds) {
          setUnavailable(prev => new Set([...prev, ...result.unavailableMenuIds!]))
          setQuantities(prev => {
            const next = { ...prev }
            result.unavailableMenuIds!.forEach(id => { next[id] = 0 })
            return next
          })
        }
        setMessageBump(b => b + 1)
        setMessage({ type: 'error', text: result.error })
        return
      }
      setConfirmingCancel(false)
      setMessageBump(b => b + 1)
      setMessage({ type: 'ok', text: successText })
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      {!isOpen && (
        <p className="rounded-lg bg-gray-100 px-4 py-3 text-sm text-gray-600">
          ただいま受付時間外です。18時から注文できます。
        </p>
      )}

      <ul className="space-y-2">
        {menu.map(m => {
          const q = quantities[m.id] ?? 0
          const isUnavailable = unavailable.has(m.id)
          const bump = bumps[m.id] ?? 0
          const cardBump = bump === 0 ? '' : bump % 2 === 1 ? 'animate-card-bump-a' : 'animate-card-bump-b'
          return (
            <li
              key={m.id}
              className={`rounded-xl shadow-sm px-4 py-3 flex items-center gap-3 transition-colors ${cardBump} ${q > 0 ? 'bg-orange-50 ring-2 ring-orange-400' : 'bg-white'}`}
            >
              <div className="flex-1 min-w-0">
                <div className={`text-sm font-medium ${isUnavailable ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                  {m.name}
                </div>
                <div className="text-xs text-gray-500">
                  {isUnavailable ? '現在は注文できません' : yen(m.price)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label={`${m.name}を1つ減らす`}
                  disabled={disabled || q === 0}
                  onClick={() => setQuantity(m.id, q - 1)}
                  className="w-9 h-9 rounded-full border border-gray-300 bg-white text-lg text-gray-700 disabled:opacity-30 active:scale-75 active:bg-gray-100 transition-all duration-100"
                >
                  −
                </button>
                {/* 選んだメニューだけ数字を目立たせる（0は薄く） */}
                <span key={bump} className={`inline-block w-6 text-center text-base ${q > 0 ? 'font-bold text-orange-600' : 'text-gray-300'} ${bump > 0 ? (directions[m.id] === 'down' ? 'animate-count-down' : 'animate-count-up') : ''}`}>{q}</span>
                <button
                  type="button"
                  aria-label={`${m.name}を1つ増やす`}
                  disabled={disabled || isUnavailable || q >= MAX_QUANTITY}
                  onClick={() => setQuantity(m.id, q + 1)}
                  className="w-9 h-9 rounded-full border border-orange-400 bg-white text-lg text-orange-600 disabled:opacity-30 active:scale-75 active:bg-orange-100 transition-all duration-100"
                >
                  ＋
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <div className="sticky bottom-0 bg-[#a9b4ba] pt-2 pb-4 space-y-2">
        <div className="flex justify-between items-baseline px-1">
          <span className="text-sm text-gray-800">合計 {count}点</span>
          <span key={totalBump} className={`inline-block origin-right text-2xl font-bold text-gray-900 ${totalBump > 0 ? (totalDirection === 'down' ? 'animate-count-down-sm' : 'animate-count-up-sm') : ''}`}>{yen(total)}</span>
        </div>

        {message && (
          <p key={messageBump} role={message.type === 'ok' ? 'status' : 'alert'} className={`animate-pop-in rounded-lg border px-3 py-2 text-sm ${message.type === 'ok' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>{message.text}</p>
        )}

        {isOpen && (
          <button
            type="button"
            disabled={disabled || !changed || (count === 0 && !hasOrder)}
            onClick={() => submit(quantities, hasOrder ? '注文を変更しました' : '注文を受け付けました')}
            className="w-full rounded-xl bg-orange-600 py-3 text-base font-bold text-white disabled:opacity-40 hover:bg-orange-700 active:scale-90 active:bg-orange-800 transition-all duration-100"
          >
            {pending ? '送信中...' : hasOrder ? (count === 0 ? '注文を取り消す' : '変更を保存する') : '注文する'}
          </button>
        )}

        {isOpen && hasOrder && (
          confirmingCancel ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-2">
              <p className="text-sm text-red-700">明日の注文をすべて取り消しますか？</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setConfirmingCancel(false)}
                  className="flex-1 rounded-lg border border-gray-300 bg-white py-2 text-sm text-gray-700 hover:bg-gray-50 active:scale-95 active:bg-gray-100 transition-all duration-100"
                >
                  やめる
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setQuantities({})
                    submit({}, '注文を取り消しました')
                  }}
                  className="flex-1 rounded-lg bg-red-600 py-2 text-sm text-white hover:bg-red-700 active:scale-95 active:bg-red-800 transition-all duration-100 disabled:opacity-40"
                >
                  取り消す
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirmingCancel(true)}
              className="w-full rounded-xl border border-red-300 bg-white py-2.5 text-sm text-red-600 hover:bg-red-50 active:scale-90 active:bg-red-100 transition-all duration-100 disabled:opacity-40"
            >
              注文を取り消す
            </button>
          )
        )}
      </div>
    </div>
  )
}
