import Link from 'next/link'
import type { StudentListItem } from '@/utils/studentOrder'

export default function DeletedStudentsSection({ students }: { students: StudentListItem[] }) {
  const groups: { label: string; students: StudentListItem[] }[] = []
  for (const s of students) {
    const label = s.enrollment_year === null ? '入学年度なし' : `${s.enrollment_year}年度入学`
    const last = groups[groups.length - 1]
    if (last && last.label === label) last.students.push(s)
    else groups.push({ label, students: [s] })
  }

  return (
    <details className="group bg-[#ebe7df] rounded-xl shadow-sm overflow-hidden">
      <summary className="px-4 py-2.5 bg-gray-50 cursor-pointer select-none active:bg-gray-200 transition-colors list-none flex items-center gap-2 [&::-webkit-details-marker]:hidden">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-gray-400 transition-transform group-open:rotate-90">
          <path fillRule="evenodd" d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
        </svg>
        <span className="text-sm font-bold text-gray-700">削除済みの生徒</span>
        <span className="text-xs text-gray-400">{students.length}人</span>
      </summary>

      {students.length === 0 ? (
        <p className="px-4 py-3 text-xs text-gray-500 bg-white">削除済みの生徒はいません</p>
      ) : (
        <div className="bg-white divide-y divide-gray-100">
          {groups.map(group => (
            <div key={group.label}>
              <div className="px-4 py-1.5 bg-gray-50 text-xs font-medium text-gray-500">{group.label}</div>
              <ul>
                {group.students.map(s => (
                  <li key={s.id}>
                    <Link
                      href={`/admin/students/${s.id}`}
                      className="flex items-center justify-between px-4 py-2 text-sm text-gray-800 hover:bg-blue-50/40 active:bg-gray-100"
                    >
                      <span className="font-medium">{s.name}</span>
                      <span className="text-xs text-gray-400">{s.dormitory}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </details>
  )
}
