'use server'

import { revalidatePath } from 'next/cache'

// 食事の申告の保存（app/api/meals）が終わったあとに呼び、ホームの内容を新しくする。
// router.refresh() と違い、電波が切れて失敗しても、画面が開き直されない
export async function refreshAfterMealSave(): Promise<void> {
  revalidatePath('/')
  revalidatePath('/admin')
}
