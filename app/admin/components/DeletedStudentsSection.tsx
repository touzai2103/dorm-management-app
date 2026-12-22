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
    <section className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100 flex items-baseline gap-2">
        <h2 className="text-sm font-bold text-gray-700">削除済みの生徒</h2>
        <span className="text-xs text-gray-400">{students.length}人</span>
      </div>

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
    </section>
  )
}
