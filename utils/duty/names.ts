// 当直のページの小さなボタンに出す先生の名前（画面とサーバーで共通）

type Person = { id: string; name: string }

// 名簿の名前は「名字 名前」の形。間に空白がないときは名字が分からないので、そのまま返す
function surnameOf(name: string): string {
  return name.trim().split(/[\s　]+/)[0]
}

// 名字だけにする。同じ名字の先生がほかにいるときは、区別できるようフルネームのままにする
export function shortTeacherNames(people: Person[]): Record<string, string> {
  const idsBySurname = new Map<string, Set<string>>()
  for (const p of people) {
    const surname = surnameOf(p.name)
    idsBySurname.set(surname, (idsBySurname.get(surname) ?? new Set()).add(p.id))
  }
  return Object.fromEntries(
    people.map(p => {
      const surname = surnameOf(p.name)
      return [p.id, idsBySurname.get(surname)!.size > 1 ? p.name : surname]
    }),
  )
}
