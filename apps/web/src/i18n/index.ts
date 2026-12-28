import { type Language, languageFromTag } from "@bugu-tunes/shared";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import ja from "./ja.json";
import zhTW from "./zh-TW.json";
import zh from "./zh.json";

export type { Language };

declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof zh };
  }
}

export const languages = {
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  en: "English",
  ja: "日本語",
} satisfies Record<Language, string>;

export function browserLanguage(preferences: readonly string[]): Language {
  const codes = preferences.map(languageFromTag);
  return (
    codes.find((code) => code === "zh-CN" || code === "zh-TW") ??
    codes.find((code) => code === "en" || code === "ja") ??
    "zh-CN"
  );
}

export const resources = {
  "zh-CN": { translation: zh },
  "zh-TW": { translation: zhTW },
  en: { translation: en },
  ja: { translation: ja },
} satisfies Record<Language, { translation: typeof zh }>;

export const i18n = createInstance();
// 静态导出和首次水合使用同一份中文内容，挂载后再读取浏览器偏好。
void i18n.use(initReactI18next).init({
  resources,
  lng: "zh-CN",
  load: "currentOnly",
  fallbackLng: false,
  initAsync: false,
  interpolation: { escapeValue: false },
});
