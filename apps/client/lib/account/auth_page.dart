part of '../main.dart';

class _AuthDialog extends StatefulWidget {
  const _AuthDialog(this.home);
  final _RecorderPageState home;
  @override
  State<_AuthDialog> createState() => _AuthDialogState();
}

class _AuthDialogState extends State<_AuthDialog> {
  final username = TextEditingController(),
      email = TextEditingController(),
      password = TextEditingController();
  bool register = false, waiting = false;
  String? error;
  bool get canSubmit =>
      !waiting && username.text.trim().isNotEmpty && password.text.isNotEmpty;
  @override
  void dispose() {
    username.dispose();
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    final home = widget.home;
    FocusScope.of(context).unfocus();
    setState(() {
      waiting = true;
      error = null;
    });
    try {
      final token = await home.verification();
      if (token == null || !mounted) return;
      await home.api.request(
        'POST',
        register ? 'auth/register' : 'auth/login',
        {
          'username': username.text.trim(),
          'password': password.text,
          if (register && email.text.trim().isNotEmpty)
            'email': email.text.trim(),
          if (token.isNotEmpty) 'turnstile_token': token,
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = home.apiError(e));
    } finally {
      if (mounted) setState(() => waiting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.home.t;

    Widget field(
      String label,
      TextEditingController controller,
      String hint, {
      TextInputType type = TextInputType.text,
      bool secret = false,
    }) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: _fieldLabel),
        const SizedBox(height: 4),
        TextField(
          controller: controller,
          obscureText: secret,
          keyboardType: type,
          enabled: !waiting,
          autofillHints: secret
              ? [register ? AutofillHints.newPassword : AutofillHints.password]
              : type == TextInputType.emailAddress
              ? const [AutofillHints.email]
              : [register ? AutofillHints.newUsername : AutofillHints.username],
          autocorrect: false,
          enableSuggestions: false,
          textInputAction: secret ? TextInputAction.done : TextInputAction.next,
          onChanged: (_) => setState(() => error = null),
          onSubmitted: secret && canSubmit ? (_) => submit() : null,
          decoration: _textInput(hint: hint),
          style: const TextStyle(
            fontSize: 14,
            height: 20 / 14,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    );

    return PopScope(
      canPop: !waiting,
      child: Dialog(
        backgroundColor: cream,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
          side: const BorderSide(color: Colors.white),
        ),
        insetPadding: const EdgeInsets.all(16),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 384),
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: AutofillGroup(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.all(4),
                    decoration: const ShapeDecoration(
                      color: Color(0xccffffff),
                      shape: StadiumBorder(),
                    ),
                    child: Row(
                      spacing: 4,
                      children: [
                        for (final signUp in [false, true])
                          Expanded(
                            child: Material(
                              color: register == signUp
                                  ? peach
                                  : Colors.transparent,
                              shape: const StadiumBorder(),
                              child: InkWell(
                                customBorder: const StadiumBorder(),
                                onTap: waiting
                                    ? null
                                    : () => setState(() {
                                        register = signUp;
                                        error = null;
                                      }),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    vertical: 8,
                                    horizontal: 2,
                                  ),
                                  child: Text(
                                    signUp
                                        ? t('注册新账号', '註冊新帳號', 'Register', '新規登録')
                                        : t('登录账号', '登入帳號', 'Sign in', 'ログイン'),
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      color: register == signUp
                                          ? Colors.white
                                          : softInk,
                                      fontWeight: FontWeight.w900,
                                      fontSize: 12,
                                      height: 16 / 12,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    register
                        ? t('注册创作者账号', '註冊創作者帳號', 'Create a creator account', 'クリエイター登録')
                        : t('创作者登录', '創作者登入', 'Creator sign-in', 'クリエイターログイン'),
                    textAlign: TextAlign.center,
                    style: _subheading.copyWith(fontSize: 18),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    t(
                      '登录后可在任意设备管理你投稿的谱面（普通听谱练琴无需登录）',
                      '登入後可在任意裝置管理你投稿的譜面（普通聽譜練琴無需登入）',
                      'Sign in to manage submissions across devices. Listen and practice without an account.',
                      'ログインすると他の端末でも投稿を管理できます。試聴や練習にはログイン不要です。',
                    ),
                    textAlign: TextAlign.center,
                    style: _fieldLabel,
                  ),
                  const SizedBox(height: 16),
                  field(
                    register
                        ? t('用户名 *', '使用者名稱 *', 'Username *', 'ユーザー名 *')
                        : t('用户名或邮箱', '使用者名稱或電子信箱', 'Username or email', 'ユーザー名またはメール'),
                    username,
                    register
                        ? t(
                            '2–24 位，支持文字、数字、下划线和连字符',
                            '2–24 位，支援文字、數字、底線和連字元',
                            '2–24 letters, numbers, _ or -',
                            '2〜24文字、文字・数字・_・-',
                          )
                        : t(
                            '输入用户名或注册邮箱',
                            '輸入使用者名稱或註冊電子信箱',
                            'Enter your username or email',
                            'ユーザー名またはメールアドレス',
                          ),
                  ),
                  if (register) ...[
                    const SizedBox(height: 10),
                    field(
                      t(
                        '邮箱（选填，可用于登录，不公开）',
                        '電子信箱（選填，可用於登入，不公開）',
                        'Email (optional, private)',
                        'メール（任意・非公開）',
                      ),
                      email,
                      'name@example.com',
                      type: TextInputType.emailAddress,
                    ),
                  ],
                  const SizedBox(height: 10),
                  field(
                    t('密码 *', '密碼 *', 'Password *', 'パスワード *'),
                    password,
                    t('至少 6 位字符', '至少 6 位字元', 'At least 6 characters', '6文字以上'),
                    secret: true,
                  ),
                  if (register) ...[
                    const SizedBox(height: 10),
                    Text(
                      t(
                        '暂不支持找回密码，请妥善保存用户名和密码。',
                        '暫不支援找回密碼，請妥善儲存使用者名稱和密碼。',
                        'Password recovery is not available yet. Keep your login details safe.',
                        'パスワードの再設定は未対応です。ログイン情報を大切に保管してください。',
                      ),
                      style: _fieldLabel,
                    ),
                  ],
                  if (error != null) ...[
                    const SizedBox(height: 10),
                    Text(error!, style: _fieldLabel.copyWith(color: danger)),
                  ],
                  const SizedBox(height: 18),
                  Wrap(
                    alignment: WrapAlignment.center,
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      Chunky(
                        height: 36,
                        fontSize: 12,
                        label: t('取消', '取消', 'Cancel', 'キャンセル'),
                        tone: Tone.white,
                        onPressed: waiting
                            ? null
                            : () => Navigator.pop(context),
                      ),
                      Chunky(
                        height: 36,
                        fontSize: 12,
                        label: waiting
                            ? '…'
                            : register
                            ? t('注册并登录', '註冊並登入', 'Create account', '登録してログイン')
                            : t('登录', '登入', 'Sign in', 'ログイン'),
                        onPressed: canSubmit ? submit : null,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
