'use client'

import { useState } from 'react'

// 食事の「食べる・食べない」のトグル（生徒の画面と管理画面の代理変更で共通）。
// 押したことがはっきり伝わるよう、大きめに動かす：
//   ・つまみが行き過ぎて戻るように弾んで動く
//   ・トグル全体と上の「朝食・夕食」の文字がぽんと膨らんで戻る
//   ・下の「食べる／食べない」の文字が弾んで出る
// 開いた直後は動かさず、押したときだけ動かす（押した回数 bump を数え、0 のあいだは動きを付けない）。
// 膨らむ動きは、つまみのすべる動きを途切れさせないよう、作り直さずに動きの名前を交互に替えてやり直す。
export default function MealToggle({
  label,
  value,
  disabled = false,
  onChange,
  className = '',
}: {
  label: string
  value: boolean
  disabled?: boolean
  onChange: () => void
  className?: string
}) {
  const [bump, setBump] = useState(0)

  function handleClick() {
    setBump(b => b + 1)
    onChange()
  }

  const pop = bump === 0 ? '' : bump % 2 === 1 ? 'animate-bump-a' : 'animate-bump-b'
  const labelPop = bump === 0 ? '' : bump % 2 === 1 ? 'animate-label-bump-a' : 'animate-label-bump-b'

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      aria-pressed={value}
      className={`flex flex-col items-center gap-1 active:scale-90 transition-transform duration-100 ${className}`}
    >
      <span className={`inline-block text-xs text-gray-500 ${labelPop}`}>{label}</span>
      <div className={`relative ${pop}`}>
        <div
          className={`relative w-12 h-6 rounded-full transition-colors duration-300 ${
            value ? 'bg-green-500' : 'bg-gray-200'
          } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <span
            className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-[left] duration-500 ease-[cubic-bezier(0.34,1.9,0.5,1)] ${
              value ? 'left-6' : 'left-0.5'
            }`}
          />
        </div>
      </div>
      <span
        key={bump}
        className={`text-xs font-medium ${value ? 'text-green-600' : 'text-gray-400'} ${bump > 0 ? 'animate-pop-in' : ''}`}
      >
        {value ? '食べる' : '食べない'}
      </span>
    </button>
  )
}
