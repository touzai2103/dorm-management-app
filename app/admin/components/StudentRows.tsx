'use client'

import { Fragment, useState } from 'react'
import { useRouter } from 'next/navigation'
import { closedHalfClass } from './closedHalf'
import { isMealClosed, type Closure, type Residence } from '@/utils/closures/rules'
import { CLUB_COLORS, DEFAULT_CLUB_COLOR, CLUB_TINTS, DEFAULT_CLUB_TINT } from '@/utils/studentOrder'

type DeclRecord = Record<string, { breakfast: boolean; dinner: boolean }>

function MealMark({ eat, closed }: { eat: boolean; closed: boolean }) {
  if (closed) return <span className="flex-1 text-center text-xs text-gray-500">閉</span>
  return <span className={`flex-1 text-center ${eat ? 'text-red-500' : 'text-gray-500'}`}>{eat ? '●' : '✕'}</span>
}

export default function StudentRows({
  students,
  declMap,
  closures,
  residences,
  dates,
  nameColWidth,
}: {
  students: { id: string; name: string; club: string }[]
  declMap: DeclRecord
  closures: Closure[]
  residences: Record<string, Residence>
  dates: string[]
  nameColWidth?: number
}) {
  const router = useRouter()
  const [navigatingId, setNavigatingId] = useState<string | null>(null)
  let groupIdx = 0

  return (
    <>
      {students.map((s, idx) => {
        const isNewClubGroup = idx === 0 || students[idx - 1].club !== s.club
        groupIdx = isNewClubGroup ? 0 : groupIdx + 1
        const isNavigating = navigatingId === s.id
        const baseRow = groupIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
        const baseSticky = groupIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50'
        const clubColor = CLUB_COLORS[s.club] ?? DEFAULT_CLUB_COLOR
        const clubTint = CLUB_TINTS[s.club] ?? DEFAULT_CLUB_TINT

        return (
          <Fragment key={s.id}>
          {isNewClubGroup && (
            <tr>
              <td
                style={{
                  backgroundColor: clubTint,
                  boxShadow: `inset 4px 0 0 0 ${clubColor}`,
                  width: nameColWidth,
                  minWidth: nameColWidth,
                }}
                className="sticky left-0 z-10 border-b border-r border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-600 whitespace-nowrap"
              >
                {s.club}
                <span className="ml-2 text-[10px] font-normal text-gray-400">
                  {students.filter(st => st.club === s.club).length}人
                </span>
              </td>
              <td
                colSpan={dates.length}
                style={{ backgroundColor: clubTint }}
                className="border-b border-gray-200"
              />
            </tr>
          )}
          <tr
            onClick={() => {
              sessionStorage.setItem(`scroll:${window.location.pathname}`, String(window.scrollY))
              setNavigatingId(s.id)
              router.push(`/admin/students/${s.id}`)
            }}
            className={`group cursor-pointer transition-all duration-150 ${
              isNavigating
                ? 'bg-gray-200 opacity-50'
                : `${baseRow} hover:bg-blue-50/40`
            }`}
          >
            <td
              style={{
                boxShadow: `inset 4px 0 0 0 ${clubColor}`,
                width: nameColWidth,
                minWidth: nameColWidth,
              }}
              className={`sticky left-0 z-10 border-r border-gray-100 px-3 py-2 font-medium text-gray-800 whitespace-nowrap transition-all duration-150 ${
                isNavigating ? 'bg-gray-200' : `${baseSticky} group-hover:bg-[#f9fbff]`
              }`}
            >
              {s.name}
            </td>
            {dates.map(date => {
              const decl = declMap[`${s.id}:${date}`]
              const closed = {
                breakfast: isMealClosed(closures, residences[s.id], date, 'breakfast'),
                dinner: isMealClosed(closures, residences[s.id], date, 'dinner'),
              }
              // 1日じゅう閉寮の日は、1つの灰色のマスにする（未申告の色も付けない）
              if (closed.breakfast && closed.dinner) {
                return <td key={date} className="border-r border-gray-100 bg-gray-200 p-0 text-center text-xs text-gray-500">閉寮</td>
              }
              const neverTouched = decl === undefined
              return (
                <td key={date} className={`border-r border-gray-100 p-0 text-center ${neverTouched ? 'bg-amber-200' : ''} ${closedHalfClass(closed.breakfast, closed.dinner)}`}>
                  <div className="flex justify-center items-center w-full py-2 text-base">
                    <MealMark eat={decl?.breakfast ?? false} closed={closed.breakfast} />
                    {/* 片方だけ閉寮の日は、灰色の境目が区切りになるので線は見せない（●・✕ の位置をそろえるため幅は残す） */}
                    <span className={closed.breakfast || closed.dinner ? 'invisible' : 'text-gray-300'}>|</span>
                    <MealMark eat={decl?.dinner ?? false} closed={closed.dinner} />
                  </div>
                </td>
              )
            })}
          </tr>
          </Fragment>
        )
      })}
    </>
  )
}
