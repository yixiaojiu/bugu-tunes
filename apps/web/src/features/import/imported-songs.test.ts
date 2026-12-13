import { describe, expect, it } from "vitest";
import { IMPORT_PROMPTS, PROMPT_EXAMPLE } from "@/features/import/import-prompt";
import { parseSongJson } from "@/features/import/imported-songs";

describe("import prompt example", () => {
  it("提示词里的示例能通过校验", () => {
    for (const prompt of Object.values(IMPORT_PROMPTS)) {
      const example = prompt.split("```json")[1].split("```")[0];
      expect(parseSongJson(example)).toEqual(PROMPT_EXAMPLE);
    }
  });
});
