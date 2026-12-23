// 弁当注文アプリへの送信に失敗した理由を、管理画面に出す文にする。
// bento_sync_queue.last_error にはシステムのエラー文をそのまま残し（調べるときに使う）、画面に出すときにここで置き換える。
// 上から順に調べ、最初に当てはまったものを使う（回数の上限は 403 で返ることもあるので、権限より先に見る）
const RULES: [RegExp, string][] = [
  [/照合されていません/, 'この寮生は、弁当の名簿と照合できていません。この画面の「名簿の照合」を確かめてください。'],
  [/名簿に生徒が見つかりません/, '弁当注文アプリの名簿に、この寮生が見つかりません。弁当注文アプリで名簿を確かめてください。'],
  [/quota|rate ?limit|too many requests|resource.?exhausted|\b429\b/i, '注文が集中して、一度に送れる数を超えました。1分ほど待ってから、送り直してください。'],
  [/必要な列がありません|シート「.*」が見つかりません|unable to parse range/i, '弁当注文アプリのシートか列の名前が変わっています。元の名前に戻してから、送り直してください。'],
  [/行の位置が変わった|の行がありません/, '送っている間に、弁当注文アプリの注文が書き換わりました。送り直してください。'],
  [/permission|forbidden|\b403\b/i, '弁当注文アプリのシートを開く権限がありません。シートの共有が外れていないか確かめてください。'],
  [/entity was not found|\b404\b/i, '弁当注文アプリのシートが見つかりません。シートが削除されていないか確かめてください。'],
  [/設定されていません|invalid_grant|invalid jwt|unauthenticated|invalid authentication|DECODER|JSON/i, 'このアプリの接続の設定に問題があります。送り直しても直らないときは、アプリの開発担当に知らせてください。'],
  [/ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EPIPE|socket|network|fetch failed|timed? ?out|aborted|premature close|unavailable|internal error|backend error|bad gateway|\b50[0-4]\b/i, '通信が途切れたか、Google側が不調です。少し待ってから、送り直してください。'],
  [/弁当注文の.*失敗しました/, 'このアプリの注文を読み込めませんでした。少し待ってから、送り直してください。'],
]

export function describeSendError(raw: string | null): string | null {
  if (!raw) return null
  return RULES.find(([pattern]) => pattern.test(raw))?.[1]
    ?? '原因のわからない失敗です。送り直しても直らないときは、アプリの開発担当に知らせてください。'
}
