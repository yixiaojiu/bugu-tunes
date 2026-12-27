export async function fetchSponsorCount(
  userId: string,
  token: string,
  ts: number,
  fetchImpl: typeof fetch,
): Promise<number> {
  // 爱发电按参数名排序后签名，只查第一页的累计人数。
  const params = JSON.stringify({ page: 1 });
  const input = new TextEncoder().encode(`${token}params${params}ts${ts}user_id${userId}`);
  const digest = await crypto.subtle.digest("MD5", input);
  const sign = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  const response = await fetchImpl("https://afdian.com/api/open/query-sponsor", {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, params, ts, sign }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("爱发电请求失败");
  // 错误响应可能带有签名调试信息，禁止记录或转发原文。
  const result = await response.json<{ ec: number; data: { total_count: number } }>();
  if (result.ec !== 200) throw new Error("爱发电查询失败");
  const count = result.data.total_count;
  if (!Number.isSafeInteger(count) || count < 0) throw new Error("爱发电人数无效");
  return count;
}
