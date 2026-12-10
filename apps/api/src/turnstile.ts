const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileVerificationResult {
  ok: boolean;
  error?: string;
}

/**
 * 校验 Cloudflare Turnstile 令牌。
 * 当未配置 TURNSTILE_SECRET_KEY（如本地开发与单测环境）时直接放行，线上配置后强制校验。
 */
export async function verifyTurnstileToken(
  secretKey: string | undefined,
  token: string | undefined,
  remoteIp: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<TurnstileVerificationResult> {
  if (secretKey === undefined || secretKey.trim() === "") {
    return { ok: true };
  }
  if (token === undefined || token.trim() === "") {
    return { ok: false, error: "请先完成人机验证再提交" };
  }

  const form = new URLSearchParams();
  form.set("secret", secretKey.trim());
  form.set("response", token.trim());
  if (remoteIp !== null && remoteIp !== "") {
    form.set("remoteip", remoteIp);
  }

  const response = await fetchImpl(TURNSTILE_VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  if (!response.ok) {
    return { ok: false, error: "人机验证服务暂时不可用，请稍后重试" };
  }

  const data = (await response.json()) as { success?: boolean };
  if (data.success !== true) {
    return { ok: false, error: "人机验证未通过，请刷新后重试" };
  }
  return { ok: true };
}
