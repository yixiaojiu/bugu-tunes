'use client';

import type { AdminSubmissionItem, SubmissionStatus } from '@bugu-tunes/shared';
import { isHttpUrl, parseSheet, sliceSheetByBars } from '@bugu-tunes/shared';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  adminListSubmissions,
  adminReviewSubmission,
  adminTakedownSong,
  isCommunityApiEnabled,
  loginAccount,
  logoutAccount,
  PUBLIC_CACHE_MINUTES,
  TURNSTILE_SITE_KEY,
  useCurrentUser,
} from '@/features/community/api';
import { TurnstileWidget } from '@/features/community/turnstile-widget';
import { SheetView } from '@/features/sheet/sheet-view';
import { usePreview } from '@/features/sheet/use-preview';

const FILTER_TABS: { value: SubmissionStatus | 'all'; label: string }[] = [
  { value: 'pending', label: '待审核' },
  { value: 'approved', label: '已通过' },
  { value: 'rejected', label: '已驳回' },
  { value: 'all', label: '全部' },
];

export function AdminConsole() {
  const apiEnabled = isCommunityApiEnabled();

  const { user, loaded: authLoaded, error: authError } = useCurrentUser(apiEnabled, 'server');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | undefined>(undefined);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [loginBusy, setLoginBusy] = useState(false);

  const [statusFilter, setStatusFilter] = useState<SubmissionStatus | 'all'>('pending');
  const [submissions, setSubmissions] = useState<AdminSubmissionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const listRequest = useRef(0);
  const loadList = useCallback(async (status: SubmissionStatus | 'all') => {
    const request = ++listRequest.current;
    setLoading(true);
    setError(null);
    try {
      const items = await adminListSubmissions(status);
      if (request === listRequest.current) setSubmissions(items);
    } catch (err) {
      if (request === listRequest.current) {
        setSubmissions([]);
        setError((err as Error).message);
      }
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, []);

  const adminId = user?.role === 'admin' ? user.id : null;
  useEffect(() => {
    if (adminId !== null) {
      void loadList(statusFilter);
    } else {
      setSubmissions([]);
      setNoteById({});
    }
    return () => {
      listRequest.current++;
    };
  }, [adminId, statusFilter, loadList]);

  if (!apiEnabled) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center">
        <h1 className="text-2xl font-black">未配置后端 API</h1>
        <p className="mt-2 text-sm font-semibold text-ink/60">
          请先设置环境变量 <code className="rounded bg-white px-1.5 py-0.5">NEXT_PUBLIC_API_BASE_URL</code>
          ，再使用站内审核台。
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-full bg-white px-4 py-2 text-sm font-bold text-ink/70 ring-1 ring-white"
        >
          ← 返回首页
        </Link>
      </main>
    );
  }

  if (!authLoaded) {
    return null;
  }

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (TURNSTILE_SITE_KEY !== '' && !turnstileToken) {
      setError('请先完成人机验证');
      return;
    }
    setLoginBusy(true);
    try {
      await loginAccount({
        username: usernameInput,
        password: passwordInput,
        turnstile_token: turnstileToken,
      });
      setPasswordInput('');
      setTurnstileToken(undefined);
      setTurnstileResetKey(prev => prev + 1);
    } catch (err) {
      setError((err as Error).message);
      setTurnstileToken(undefined);
      setTurnstileResetKey(prev => prev + 1);
    } finally {
      setLoginBusy(false);
    }
  }

  if (user === null) {
    return (
      <main className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-[2rem] bg-white/75 p-6 ring-1 ring-white">
          <h1 className="text-2xl font-black">曲谱审核后台</h1>
          <p className="mt-1 text-xs font-semibold text-ink/60">请使用已获管理员权限的账号登录。</p>
          <form onSubmit={event => void handleLogin(event)} className="mt-4 space-y-3">
            <input
              type="text"
              autoComplete="username"
              value={usernameInput}
              onChange={event => setUsernameInput(event.target.value)}
              placeholder="管理员用户名或邮箱"
              className="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
            />
            <input
              type="password"
              autoComplete="current-password"
              value={passwordInput}
              onChange={event => setPasswordInput(event.target.value)}
              placeholder="密码"
              className="w-full rounded-2xl bg-white px-3.5 py-2.5 text-sm font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
            />
            <TurnstileWidget key={turnstileResetKey} onTokenChange={setTurnstileToken} />
            {(error || authError) && <p className="text-xs font-bold text-[#c0446b]">{error || authError}</p>}
            <button
              type="submit"
              disabled={loginBusy || usernameInput.trim() === '' || passwordInput === ''}
              className="w-full rounded-full bg-peach py-2.5 text-sm font-black text-white shadow-[0_4px_0_#e07f4a] disabled:opacity-50"
            >
              {loginBusy ? '登录中…' : '登录审核后台'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (user.role !== 'admin') {
    return (
      <main className="mx-auto max-w-md px-4 py-12 text-center">
        <div className="rounded-[2rem] bg-white/75 p-6 ring-1 ring-white">
          <h1 className="text-2xl font-black">无管理员权限</h1>
          <p className="mt-2 text-sm font-semibold text-ink/65">
            当前登录账号「{user.username}」为普通创作者，无权访问审核台。
          </p>
          {error && <p className="text-sm text-[#c0446b]">{error}</p>}
          <div className="mt-5 flex justify-center gap-2">
            <Link
              href="/"
              className="rounded-full bg-white px-4 py-2 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3]"
            >
              ← 返回曲库
            </Link>
            <button
              type="button"
              onClick={() => void logoutAccount().catch(err => setError(err.message))}
              className="rounded-full bg-peach px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_#e07f4a]"
            >
              切换管理员账号
            </button>
          </div>
        </div>
      </main>
    );
  }

  async function handleReview(submissionId: string, decision: 'approve' | 'reject') {
    setBusyId(submissionId);
    setError(null);
    try {
      const { submission, song } = await adminReviewSubmission(submissionId, {
        decision,
        review_note: noteById[submissionId]?.trim() || undefined,
      });
      if (statusFilter === 'pending') {
        // 列表已满时才需要从服务端补齐下一条待审记录。
        if (submissions.length === 100) await loadList(statusFilter);
        else setSubmissions(items => items.filter(item => item.id !== submissionId));
      } else {
        setSubmissions(items => items.map(item => {
          if (item.id === submissionId) return { ...item, ...submission, current_song: song };
          return item.song_id === submission.song_id ? { ...item, current_song: song } : item;
        }));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleTakedown(songId: string) {
    setBusyId(songId);
    setError(null);
    try {
      await adminTakedownSong(songId);
      if (statusFilter === 'rejected' || submissions.some(item => item.song_id === songId && item.status === 'pending')) {
        // 下架还会驳回待审修订，重新读取服务端生成的审核记录。
        await loadList(statusFilter);
      } else {
        setSubmissions(items => items.map(item => item.song_id === songId ? { ...item, current_song: null } : item));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 pb-12">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1 rounded-full bg-white/60 px-3 py-1.5 text-sm font-bold text-ink/70 ring-1 ring-white hover:bg-white"
        >
          ← 返回曲库
        </Link>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/75 px-3 py-1.5 text-xs font-black text-ink ring-1 ring-white">
            管理员：{user.username}
          </span>
          <button
            type="button"
            disabled={loading || busyId !== null}
            onClick={() => void loadList(statusFilter)}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-ink/75 ring-1 ring-[#e8d2c3] hover:bg-cream"
          >
            刷新列表
          </button>
          <button
            type="button"
            onClick={() => void logoutAccount().catch(err => setError(err.message))}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-ink/55 ring-1 ring-[#e8d2c3] hover:text-ink"
          >
            退出登录
          </button>
        </div>
      </div>

      <header className="mb-5">
        <h1 className="text-3xl font-black">曲谱审核台</h1>
        <p className="mt-1 text-sm font-semibold text-ink/55">
          可试听玩家投稿并审核。上架和下架结果可能需要 {PUBLIC_CACHE_MINUTES} 分钟才会同步到其他玩家的曲库。
        </p>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTER_TABS.map(tab => (
          <button
            key={tab.value}
            type="button"
            disabled={busyId !== null}
            onClick={() => setStatusFilter(tab.value)}
            className={`rounded-full px-4 py-1.5 text-sm font-black transition ${
              statusFilter === tab.value
                ? 'bg-peach text-white shadow-[0_3px_0_#e07f4a]'
                : 'bg-white/70 text-ink/65 hover:bg-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error !== null && (
        <p className="mb-4 rounded-2xl bg-[#ffe7ef] px-4 py-2.5 text-sm font-bold text-[#c0446b]">{error}</p>
      )}

      {error !== null && submissions.length === 0 ? null : loading ? (
        <p className="py-12 text-center text-sm font-bold text-ink/50">加载中…</p>
      ) : submissions.length === 0 ? (
        <div className="rounded-[2rem] bg-white/65 p-10 text-center ring-1 ring-white">
          <p className="font-bold text-ink/55">当前分类下没有投稿记录</p>
        </div>
      ) : (
        <div className="space-y-5">
          {submissions.map(item => (
            <AdminSubmissionCard
              key={item.id}
              item={item}
              note={noteById[item.id] ?? ''}
              onNoteChange={value => setNoteById(prev => ({ ...prev, [item.id]: value }))}
              busy={busyId === item.id || busyId === item.song_id}
              onApprove={() => void handleReview(item.id, 'approve')}
              onReject={() => void handleReview(item.id, 'reject')}
              onTakedown={() => void handleTakedown(item.song_id)}
            />
          ))}
        </div>
      )}
    </main>
  );
}

function AdminSubmissionCard({
  item,
  note,
  onNoteChange,
  busy,
  onApprove,
  onReject,
  onTakedown,
}: {
  item: AdminSubmissionItem;
  note: string;
  onNoteChange: (value: string) => void;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onTakedown: () => void;
}) {
  const parsedSheet = useMemo(() => {
    try {
      return parseSheet(item.payload.sheet);
    } catch {
      return null;
    }
  }, [item.payload.sheet]);

  return (
    <article className="rounded-[2rem] bg-white/75 p-5 ring-1 ring-white">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                item.action === 'update' ? 'bg-[#e6f3ff] text-[#2468a2]' : 'bg-[#ffe7ef] text-[#c0446b]'
              }`}
            >
              {item.action === 'update' ? '修订' : '新投稿'}
            </span>
            <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-black text-ink/70">
              {item.status === 'pending' ? '待审核' : item.status === 'approved' ? '已通过' : '已驳回'}
            </span>
            <h2 className="text-xl font-black">{item.payload.title}</h2>
          </div>
          {item.payload.subtitle && <p className="mt-0.5 text-sm font-semibold text-ink/60">{item.payload.subtitle}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold text-ink/55">
            <span>投稿账号：{item.owner_username}</span>
            <span>·</span>
            <span>曲目 ID: {item.song_id}</span>
            <span>·</span>
            <span>{item.payload.bpm} BPM</span>
            {item.payload.difficulty && (
              <>
                <span>·</span>
                <span>难度 {item.payload.difficulty} 星</span>
              </>
            )}
            {item.payload.author && (
              <>
                <span>·</span>
                <span>
                  署名：
                  {item.payload.author_url && isHttpUrl(item.payload.author_url) ? (
                    <a href={item.payload.author_url} target="_blank" rel="noopener noreferrer" className="underline">
                      {item.payload.author} ↗
                    </a>
                  ) : (
                    item.payload.author
                  )}
                </span>
              </>
            )}
            <span>·</span>
            <span>提交时间：{new Date(item.created_at).toLocaleString('zh-CN')}</span>
          </div>
          {item.payload.tags && item.payload.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.payload.tags.map(tag => (
                <span key={tag} className="rounded-full bg-cream px-2 py-0.5 text-xs font-bold text-ink/70">
                  {tag}
                </span>
              ))}
            </div>
          )}
          {item.payload.notes && (
            <p className="mt-2 rounded-xl bg-cream/80 px-3 py-1.5 text-xs font-semibold text-ink/70">
              作者备注：{item.payload.notes}
            </p>
          )}
        </div>
      </div>

      {item.action === 'update' && item.current_song !== null && (
        <div className="mt-3 rounded-2xl bg-[#e6f3ff]/70 p-3 text-xs font-semibold text-ink/75">
          <div className="font-black text-[#2468a2]">对比当前线上版本：</div>
          <div className="mt-1">
            旧标题：{item.current_song.title}（{item.current_song.bpm} BPM）
            {item.current_song.sheet !== item.payload.sheet ? ' · 谱面内容有改动' : ' · 谱面内容未改动'}
          </div>
        </div>
      )}

      {parsedSheet !== null && (
        <div className="mt-3 rounded-2xl bg-cream/70 p-3">
          <AdminSheetAudition
            key={`${item.id}:${item.payload.bpm}:${item.payload.sheet}`}
            sheet={parsedSheet}
            bpm={item.payload.bpm}
          />
        </div>
      )}

      {item.review_note && item.status !== 'pending' && (
        <p className="mt-3 text-xs font-bold text-ink/60">审核备注：{item.review_note}</p>
      )}

      {item.status === 'pending' && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            value={note}
            onChange={event => onNoteChange(event.target.value)}
            placeholder="可选审核备注（驳回建议填写原因，作者可见）"
            className="flex-1 rounded-2xl bg-white px-3.5 py-2 text-xs font-semibold text-ink ring-1 ring-[#f0d9c8] outline-none focus:ring-2 focus:ring-peach"
          />
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onApprove}
              className="rounded-full bg-[#2f9e66] px-4 py-2 text-xs font-black text-white shadow-[0_3px_0_#22794d] disabled:opacity-50"
            >
              {busy ? '处理中…' : '通过并上架'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onReject}
              className="rounded-full bg-[#e0527b] px-4 py-2 text-xs font-black text-white shadow-[0_3px_0_#b83a5f] disabled:opacity-50"
            >
              驳回
            </button>
          </div>
        </div>
      )}

      {item.current_song !== null && item.status !== 'pending' && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onTakedown}
            className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-[#c0446b] ring-1 ring-[#f2c4d4] hover:bg-[#ffe7ef] disabled:opacity-50"
          >
            下架线上谱面
          </button>
        </div>
      )}
    </article>
  );
}

function AdminSheetAudition({ sheet, bpm }: { sheet: ReturnType<typeof parseSheet>; bpm: number }) {
  const slice = useMemo(() => sliceSheetByBars(sheet, null), [sheet]);
  const preview = usePreview(slice, bpm, false);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={preview.playing ? preview.stop : preview.start}
          className="rounded-full bg-peach px-4 py-1.5 text-xs font-black text-white shadow-[0_2px_0_#e07f4a]"
        >
          {preview.playing ? '■ 停止试听' : '▶ 试听谱面'}
        </button>
        <span className="text-xs font-bold text-ink/50">
          {sheet.bars.length} 小节 · {sheet.notes.length} 个音
        </span>
      </div>
      <SheetView sheet={sheet} keyLabel="keyboard" compact activeNoteIndex={preview.activeNoteIndex} />
    </div>
  );
}
