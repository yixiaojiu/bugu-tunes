"use client";

// 基于 shadcn/ui Select（https://ui.shadcn.com/r/styles/new-york-v4/select.json），按本站主题调整。
/*!
 * MIT License
 *
 * Copyright (c) 2023 shadcn
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import * as SelectPrimitive from "@radix-ui/react-select";
import type { ComponentProps } from "react";

function Select(props: ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectValue(props: ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function Chevron({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

function SelectTrigger({
  className,
  children,
  size,
  ...props
}: ComponentProps<typeof SelectPrimitive.Trigger> & { size?: "sm" | "default" }) {
  const sizing =
    size === "sm"
      ? "gap-1 px-3 py-1.5 text-xs font-black text-ink/75 sm:text-sm"
      : "h-10 gap-1.5 px-2.5 text-sm font-bold text-ink/80 sm:px-4";
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={`group inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full whitespace-nowrap transition-colors *:data-[slot=select-value]:truncate ${sizing} ${className}`}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="shrink-0 text-ink/65 transition-transform group-data-[state=open]:rotate-180">
        <Chevron className="size-4" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({ children, ...props }: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position="popper"
        align="end"
        sideOffset={6}
        collisionPadding={12}
        className="z-50 max-h-[min(18rem,var(--radix-select-content-available-height))] max-w-[min(16rem,var(--radix-select-content-available-width))] min-w-32 overflow-hidden rounded-2xl bg-white text-ink shadow-[0_8px_28px_#4b3a5526] ring-1 ring-ink/5"
        {...props}
      >
        <SelectPrimitive.ScrollUpButton className="flex justify-center py-1 text-ink/60">
          <Chevron className="size-4 rotate-180" />
        </SelectPrimitive.ScrollUpButton>
        <SelectPrimitive.Viewport className="min-w-(--radix-select-trigger-width) p-1.5">
          {children}
        </SelectPrimitive.Viewport>
        <SelectPrimitive.ScrollDownButton className="flex justify-center py-1 text-ink/60">
          <Chevron className="size-4" />
        </SelectPrimitive.ScrollDownButton>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectItem({ children, ...props }: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className="relative flex min-h-10 cursor-pointer items-center rounded-xl py-2 pr-9 pl-3 text-sm font-bold text-ink/80 outline-none select-none data-[state=checked]:bg-[#ffebdf] data-[state=checked]:text-[#a84c1a] data-highlighted:bg-cream data-[state=checked]:data-highlighted:bg-[#ffebdf] *:wrap-anywhere"
      {...props}
    >
      <span data-slot="select-item-indicator" className="absolute right-3">
        <SelectPrimitive.ItemIndicator>
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m3 8 3 3 7-7" />
          </svg>
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
