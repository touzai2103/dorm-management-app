// Supabase は一度に1000行までしか返さないので、分けて全部読む。
// page には、並び順が必ず1通りに決まる order() と range(from, to) を付けた問い合わせを渡す（並びが決まらないと、行が抜けたり重なったりする）
export async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const SIZE = 1000
  const rows: T[] = []
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + SIZE - 1)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if (!data || data.length < SIZE) return rows
  }
}
