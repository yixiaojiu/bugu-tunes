export type Language = "zh-CN" | "en" | "ja";
export type LocalizedText = Record<Language, string>;

/** 同一份校验在编辑器和 API 中运行，错误由展示方按当前语言取值。 */
export class ValidationError extends Error {
  constructor(readonly messages: LocalizedText) {
    super(messages["zh-CN"]);
  }
}

export function errorMessage(error: Error, language: Language) {
  return error instanceof ValidationError ? error.messages[language] : error.message;
}
