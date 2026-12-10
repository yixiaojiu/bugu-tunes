import { describe, expect, it } from "vitest";
import { PROMPT_EXAMPLE } from "@/features/import/import-prompt";
import { parseSongJson } from "@/features/import/imported-songs";

describe("import prompt example", () => {
  it("提示词里的示例能通过校验", () => {
    expect(parseSongJson(JSON.stringify(PROMPT_EXAMPLE))).toEqual(PROMPT_EXAMPLE);
  });
});
