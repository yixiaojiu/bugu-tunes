part of '../main.dart';

class _AuthPage extends StatefulWidget {
  const _AuthPage(this.home);
  final _RecorderPageState home;
  @override
  State<_AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends State<_AuthPage> {
  final username = TextEditingController(),
      email = TextEditingController(),
      password = TextEditingController();
  bool register = false, waiting = false;
  String? error;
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
    final title = register
        ? t('注册', 'Register', '登録')
        : t('登录', 'Sign in', 'ログイン');
    return Backdrop(
      child: Scaffold(
        backgroundColor: Colors.transparent,
        appBar: AppBar(title: Text(title)),
        body: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: ListView(
              padding: const EdgeInsets.all(22),
              children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: 8,
            children: [
              for (final color in noteColors.take(5))
                Container(
                  width: 18,
                  height: 18,
                  decoration: BoxDecoration(
                    color: color,
                    shape: BoxShape.circle,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 28),
          TextField(
            controller: username,
            autocorrect: false,
            decoration: InputDecoration(
              labelText: register
                  ? t('用户名', 'Username', 'ユーザー名')
                  : t('用户名或邮箱', 'Username or email', 'ユーザー名またはメール'),
            ),
          ),
          if (register) ...[
            const SizedBox(height: 14),
            TextField(
              controller: email,
              keyboardType: TextInputType.emailAddress,
              decoration: InputDecoration(
                labelText: t('邮箱（选填）', 'Email (optional)', 'メール（任意）'),
              ),
            ),
          ],
          const SizedBox(height: 14),
          TextField(
            controller: password,
            obscureText: true,
            enableSuggestions: false,
            autocorrect: false,
            decoration: InputDecoration(
              labelText: t('密码', 'Password', 'パスワード'),
            ),
          ),
          const SizedBox(height: 18),
          if (error != null)
            Text(error!, style: const TextStyle(color: orange)),
          const SizedBox(height: 6),
          Chunky(label: title, onPressed: waiting ? null : submit),
          const SizedBox(height: 6),
          TextButton(
            onPressed: waiting
                ? null
                : () => setState(() {
                    register = !register;
                    error = null;
                  }),
            child: Text(
              register
                  ? t('已有账号，去登录', 'Sign in instead', 'ログインへ')
                  : t('注册新账号', 'Create account', 'アカウント登録'),
            ),
          ),
        ],
      ),
    ),
    ),
    ),
    );
  }
}
