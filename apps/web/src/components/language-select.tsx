"use client";

import { useTranslation } from "react-i18next";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { languages } from "@/i18n";

export const LANGUAGE_KEY = "bugu-tunes:language";

export function LanguageSelect() {
  const { t, i18n } = useTranslation();
  return (
    <Select
      value={i18n.language}
      onValueChange={(language) => {
        localStorage.setItem(LANGUAGE_KEY, language);
        void i18n.changeLanguage(language);
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={t("site.language")}
        className="bg-white/75 ring-1 ring-white hover:bg-white"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <circle cx="12" cy="12" r="9.5" />
          <ellipse cx="12" cy="12" rx="4" ry="9.5" />
          <path d="M2.5 12h19" />
        </svg>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(languages).map(([code, label]) => (
          <SelectItem key={code} value={code}>
            <span lang={code}>{label}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
