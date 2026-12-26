import type { LocalizedText } from "@bugu-tunes/shared";

export const messages = {
  reportInvalid: {
    "zh-CN": "请选择反馈原因，补充说明请控制在 200 字以内。",
    en: "Select a reason and limit the details to 200 characters.",
    ja: "理由を選び、詳細は200文字以内で入力してください。",
  },
  reportBusy: {
    "zh-CN": "反馈太频繁，请稍等一分钟再试。",
    en: "Please wait a minute before sending another report.",
    ja: "次の報告まで1分ほどお待ちください。",
  },
  reportFailed: {
    "zh-CN": "反馈未能送达，请稍后重试。",
    en: "Could not deliver your report. Please try again later.",
    ja: "報告を送信できませんでした。しばらくしてから再度お試しください。",
  },
  changesRequired: {
    "zh-CN": "请填写下架原因，告诉作者如何修改。",
    en: "Explain why the score is being taken down and what to change.",
    ja: "公開を停止する理由と修正点を入力してください。",
  },
  login: {
    "zh-CN": "请先登录账号",
    en: "Sign in first.",
    ja: "ログインしてください。",
  },
  admin: {
    "zh-CN": "当前账号没有管理员审核权限",
    en: "An administrator account is required.",
    ja: "審査には管理者権限が必要です。",
  },
  origin: {
    "zh-CN": "不允许该来源访问",
    en: "This origin is not allowed.",
    ja: "このサイトからのアクセスは許可されていません。",
  },
  body: {
    "zh-CN": "请求体格式不正确",
    en: "Invalid request body.",
    ja: "リクエストの形式が正しくありません。",
  },
  ensemble: {
    "zh-CN": "只能关联其他已上架的竖笛或吉他谱面。请移除不可用的关联后重试。",
    en: "Link only other published recorder or guitar scores. Remove unavailable links and try again.",
    ja: "公開中の別のリコーダー譜かギター譜を選んでください。利用できない関連付けは解除してください。",
  },
  username: {
    "zh-CN": "该用户名已被注册，请换一个或直接登录",
    en: "This username is taken. Choose another or sign in.",
    ja: "このユーザー名は登録済みです。別の名前を選ぶかログインしてください。",
  },
  usernameTaken: {
    "zh-CN": "该用户名已被使用，请换一个",
    en: "This username is already taken.",
    ja: "このユーザー名はすでに使われています。",
  },
  email: {
    "zh-CN": "该邮箱已被注册，请直接登录",
    en: "This email is already registered. Please sign in.",
    ja: "このメールアドレスは登録済みです。ログインしてください。",
  },
  credentials: {
    "zh-CN": "请输入用户名或邮箱和密码",
    en: "Enter your username or email and password.",
    ja: "ユーザー名またはメールアドレスとパスワードを入力してください。",
  },
  incorrect: {
    "zh-CN": "用户名/邮箱或密码不正确",
    en: "Incorrect username, email or password.",
    ja: "ユーザー名・メールアドレスまたはパスワードが違います。",
  },
  locked: {
    "zh-CN": "密码错误次数过多，请 15 分钟后再试",
    en: "Too many incorrect attempts. Try again in 15 minutes.",
    ja: "パスワードの入力を何度も間違えました。15分後に再試行してください。",
  },
  song: {
    "zh-CN": "请求体格式不正确，需要包含 song 对象",
    en: "The request must include a song object.",
    ja: "リクエストにsongオブジェクトが必要です。",
  },
  status: {
    "zh-CN": "status 参数仅支持 pending / approved / rejected / all",
    en: "Use pending, approved, rejected or all for status.",
    ja: "statusには pending / approved / rejected / all のいずれかを指定してください。",
  },
  decision: {
    "zh-CN": "decision 必填，仅支持 approve 或 reject",
    en: "Specify approve or reject for decision.",
    ja: "decisionには approve または reject を指定してください。",
  },
  batchIds: {
    "zh-CN": "submission_ids 需要为 1–100 条待审 ID 列表",
    en: "submission_ids must be a list of 1–100 submission IDs.",
    ja: "submission_idsは1〜100件の投稿IDリストで指定してください。",
  },
  note: {
    "zh-CN": "review_note 需要是字符串",
    en: "review_note must be a string.",
    ja: "review_noteは文字列で指定してください。",
  },
  noteLimit: {
    "zh-CN": "review_note 不能超过 200 个字符",
    en: "Limit review_note to 200 characters.",
    ja: "review_noteは200文字以内にしてください。",
  },
  missing: {
    "zh-CN": "谱面不存在或已下架",
    en: "This score does not exist or is no longer published.",
    ja: "この楽譜は存在しないか、すでに公開を終了しています。",
  },
  verify: {
    "zh-CN": "请先完成人机验证再提交",
    en: "Complete verification before submitting.",
    ja: "認証を完了してから送信してください。",
  },
  unavailable: {
    "zh-CN": "人机验证服务暂时不可用，请稍后重试",
    en: "Verification is unavailable. Try again later.",
    ja: "認証サービスを利用できません。時間をおいて再試行してください。",
  },
  failed: {
    "zh-CN": "人机验证未通过，请刷新后重试",
    en: "Verification failed. Refresh the page and try again.",
    ja: "認証に失敗しました。ページを再読み込みしてお試しください。",
  },
  submission: {
    "zh-CN": "找不到对应的投稿谱面",
    en: "Submission not found.",
    ja: "投稿が見つかりません。",
  },
  edit: {
    "zh-CN": "你只能修改自己投稿的谱面",
    en: "You can only edit your own scores.",
    ja: "自分の投稿のみ編集できます。",
  },
  deleted: {
    "zh-CN": "这份谱面已下架或删除，如需重新发布请新建投稿",
    en: "This score was unpublished or deleted. Create a new submission to publish it again.",
    ja: "公開終了または削除された楽譜です。もう一度公開するには新しく投稿してください。",
  },
  remove: {
    "zh-CN": "你只能下架自己投稿的谱面",
    en: "You can only unpublish your own scores.",
    ja: "公開を取り下げられるのは自分の投稿だけです。",
  },
  deleteRecord: {
    "zh-CN": "你只能删除自己的投稿",
    en: "You can only delete your own submissions.",
    ja: "削除できるのは自分の投稿だけです。",
  },
  activeSubmission: {
    "zh-CN": "请先下架已公开的谱面或撤回待审核的投稿，再删除。",
    en: "Unpublish the score or withdraw the pending submission before deleting it.",
    ja: "公開を停止するか、審査中の投稿を取り下げてから削除してください。",
  },
  changed: {
    "zh-CN": "投稿已修改、撤回或处理，请刷新列表后重新审核",
    en: "This submission was edited, withdrawn or reviewed. Refresh the queue.",
    ja: "投稿が変更、取り消し、または審査済みです。一覧を更新してください。",
  },
  analyticsUnavailable: {
    "zh-CN": "统计数据查询失败，请稍后重试或检查 Cloudflare 只读 Token 配置",
    en: "Unable to load analytics. Try again later or verify your Cloudflare read-only token.",
    ja: "統計データの取得に失敗しました。しばらく待ってから再試行するか、Cloudflareの読み取りトークンを確認してください。",
  },
} satisfies Record<string, LocalizedText>;
