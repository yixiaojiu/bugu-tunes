import type { ReactNode, Ref } from "react";

/**
 * 站内弹窗：调用方持有 ref，用 showModal() 打开、close() 关闭。
 * showModal 打开的 dialog 自带焦点限制和 Esc 关闭；点到遮罩时 target 是 dialog 本身，据此关闭。
 */
export function Dialog({ ref, children }: { ref: Ref<HTMLDialogElement>; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: 点遮罩关闭对应的键盘操作是 dialog 自带的 Esc
    <dialog
      ref={ref}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          event.currentTarget.close();
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm animate-pop rounded-[2rem] bg-cream p-0 text-ink ring-1 ring-white backdrop:bg-ink/30 backdrop:backdrop-blur-sm"
    >
      <div className="p-6 text-center">{children}</div>
    </dialog>
  );
}
