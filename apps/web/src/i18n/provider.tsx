"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, type ReactNode, Suspense, useContext, useEffect, useState } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { LANGUAGE_KEY, LanguageSelect } from "@/components/language-select";
import { browserLanguage, i18n, languages } from "./index";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const verification = usePathname() === "/client/turnstile";
  useEffect(() => {
    const lang = verification ? new URLSearchParams(location.search).get("lang") : null;
    const language =
      lang && Object.hasOwn(languages, lang)
        ? lang
        : (localStorage.getItem(LANGUAGE_KEY) ?? browserLanguage(navigator.languages));
    const setLang = (code: string) => {
      document.documentElement.lang = code;
    };
    i18n.on("languageChanged", setLang);
    void i18n.changeLanguage(language);
    return () => {
      i18n.off("languageChanged", setLang);
    };
  }, [verification]);

  return (
    <I18nextProvider i18n={i18n}>
      {children}
      {!verification && <SiteFooter />}
    </I18nextProvider>
  );
}

function SiteFooter() {
  const { t } = useTranslation();
  const path = usePathname();
  return (
    <footer className="px-3 pt-8 pb-6 text-center text-xs text-balance text-ink/50">
      {path !== "/" && (
        <div className="mb-4">
          <LanguageSelect />
        </div>
      )}
      {t("site.fan")}
      <br />
      {t("site.rights")}
      <div className="mt-2 flex justify-center gap-4 font-bold text-ink/70">
        {path !== "/usage" && (
          <Link href="/usage" className="underline underline-offset-4 hover:text-ink">
            {t("usage.developers")}
          </Link>
        )}
        {path !== "/friends" && (
          <Link href="/friends" className="underline underline-offset-4 hover:text-ink">
            {t("friends.title")}
          </Link>
        )}
      </div>
    </footer>
  );
}

const TitleContext = createContext<((title: string) => void) | null>(null);

// 静态导出时还读不到查询参数。标题放在 Suspense 外，页面加载后再补入曲名或乐器。
export function DynamicPage({ title, children }: { title: string; children: ReactNode }) {
  const [pageTitle, setPageTitle] = useState(title);
  return (
    <TitleContext value={setPageTitle}>
      <title>{pageTitle}</title>
      <Suspense>{children}</Suspense>
    </TitleContext>
  );
}

export function usePageTitle(title: string) {
  const setPageTitle = useContext(TitleContext)!;
  useEffect(() => setPageTitle(title), [setPageTitle, title]);
}
