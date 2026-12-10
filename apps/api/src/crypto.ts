const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function randomChars(length: number, alphabet: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let result = "";
  for (const byte of bytes) {
    result += alphabet[byte % alphabet.length];
  }
  return result;
}

/** 生成 192-bit 级别高熵编辑口令（带 bg_ 前缀便于识别），仅返回给作者一次。 */
export function generateEditToken(): string {
  return `bg_${randomChars(32, BASE64URL_ALPHABET)}`;
}

/** 生成投稿记录 ID（sub_ + 16 位随机字符）。 */
export function generateSubmissionId(): string {
  return `sub_${randomChars(16, "abcdefghijklmnopqrstuvwxyz0123456789")}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** 常量时间字符串比对，防止计时侧信道攻击。 */
export function timingSafeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const maxLength = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let index = 0; index < maxLength; index += 1) {
    diff |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return diff === 0;
}
