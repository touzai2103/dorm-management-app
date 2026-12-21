// 当直（男子寮の2か所に毎晩1人ずつ先生が泊まる）の決まり。画面とサーバーの両方で使う。

export type DutyDorm = 'um' | 'nihongi'

// 並び順もこの順（画面・集計・印刷）
// short はホームの今日の行の小さなボタン用の略称
export const DUTY_DORMS: { code: DutyDorm; label: string; short: string }[] = [
  { code: 'um', label: 'コーポUM', short: 'UM' },
  { code: 'nihongi', label: 'コーポ二本木', short: '二本木' },
]

export function dormLabel(code: string): string {
  return DUTY_DORMS.find(d => d.code === code)?.label ?? code
}

export function isDutyDorm(value: unknown): value is DutyDorm {
  return value === 'um' || value === 'nihongi'
}

// 当直をするのは名簿で部活が「教師」の人（そのうち管理者が「当直あり」にした人だけにボタンを出す）
export const DUTY_TEACHER_CLUB = '教師'

// 月末の押し忘れを拾えるよう、翌月のこの日までは前の月の分も先生が記録・取り消しできる
export const PREV_MONTH_GRACE_DAYS = 3
