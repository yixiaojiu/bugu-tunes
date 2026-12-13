import type { LocalizedText } from "@bugu-tunes/shared";
import { messages } from "./messages";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileVerificationResult = { ok: true } | { ok: false; error: LocalizedText };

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
    return { ok: false, error: messages.verify };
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
    return { ok: false, error: messages.unavailable };
  }

  const data = (await response.json()) as { success?: boolean };
  if (data.success !== true) {
    return { ok: false, error: messages.failed };
  }
  return { ok: true };
}
