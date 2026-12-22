import { expect, it } from "vitest";
import { parseSheet, sliceSheetByBars } from "@/features/sheet/notation";
import { judgeRhythm } from "@/features/sheet/use-rhythm-practice";

const { notes } = sliceSheetByBars(parseSheet("1 2 | [1223]"), [1, 1]);
const initial = notes.map(() => null);
const secondsPerBeat = 0.5;

it.each([
  [-201, null],
  [-200, "good"],
  [-101, "good"],
  [-100, "perfect"],
  [180, "perfect"],
  [181, "good"],
  [320, "good"],
  [321, "miss"],
])("按键偏差 %i ms 时第一音判为 %s", (ms, expected) => {
  const result = judgeRhythm(notes, initial, ms / 1000, secondsPerBeat, "A");
  expect(result).toEqual([expected, null, null, null]);
});

it("漏掉首音后可接回已起拍的音，同键连打每次只计一音", () => {
  const hit = judgeRhythm(notes, initial, 0.125, secondsPerBeat, "S");
  expect(hit).toEqual(["miss", "perfect", null, null]);
  expect(judgeRhythm(notes, hit, 0.25, secondsPerBeat, "S")).toEqual([
    "miss",
    "perfect",
    "perfect",
    null,
  ]);
});

it("错键和抢按后面的音不会跳过当前音，超时与按键使用同一截止时间", () => {
  expect(judgeRhythm(notes, initial, 0.1, secondsPerBeat, "S")).toBe(initial);
  expect(judgeRhythm(notes, initial, 0.2, secondsPerBeat, "K")).toBe(initial);
  expect(judgeRhythm(notes, initial, 0.32, secondsPerBeat)).toBe(initial);
  expect(judgeRhythm(notes, initial, 0.321, secondsPerBeat)).toEqual(["miss", null, null, null]);
  expect(judgeRhythm(notes, initial, 0.33, secondsPerBeat, "S")).toEqual([
    "miss",
    "good",
    null,
    null,
  ]);
});
