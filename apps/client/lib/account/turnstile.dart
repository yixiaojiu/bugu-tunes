part of '../main.dart';

class _Verification extends StatefulWidget {
  const _Verification(this.home);
  final _RecorderPageState home;
  @override
  State<_Verification> createState() => _VerificationState();
}

class _VerificationState extends State<_Verification> {
  late final WebViewController controller;
  bool failed = false;
  @override
  void initState() {
    super.initState();
    final uri = Uri.parse(
      '$webOrigin/client/turnstile?lang=${widget.home.api.locale}',
    );
    controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (r) => !r.isMainFrame || Uri.parse(r.url) == uri
              ? NavigationDecision.navigate
              : NavigationDecision.prevent,
          onWebResourceError: (e) {
            if (e.isForMainFrame == true && mounted) {
              setState(() => failed = true);
            }
          },
        ),
      )
      ..addJavaScriptChannel(
        'BuguVerification',
        onMessageReceived: (message) {
          if (mounted && ModalRoute.of(context)!.isCurrent) {
            Navigator.pop(context, message.message);
          }
        },
      )
      ..loadRequest(uri);
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.home.t;
    return Scaffold(
      appBar: AppBar(title: Text(t('人机验证', '人機驗證', 'Verification', '認証'))),
      body: failed
          ? Center(
              child: Text(
                t('验证加载失败', '驗證載入失敗', 'Verification failed to load', '認証の読み込みに失敗しました'),
              ),
            )
          : WebViewWidget(controller: controller),
    );
  }
}
