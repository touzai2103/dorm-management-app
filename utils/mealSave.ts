// 寮生の食事の申告の保存で、画面（MealCalendar）と受け口（app/api/meals）が使う型

export type MealChange = { date: string; breakfast: boolean; dinner: boolean }

export type MealSaveError = 'deadline' | 'closed' | 'auth' | 'error'

// failed：保存できなかった日とその理由（載っていない日は保存できた）
// savedAt：保存が終わった時刻（サーバーの時計。これより前に読んだ内容で画面を上書きしないため）
export type MealSaveResponse = { failed: Record<string, MealSaveError>; savedAt: number }

// 一度に受け付ける日数（ホームに出している日数）
export const MAX_MEAL_CHANGES = 15
