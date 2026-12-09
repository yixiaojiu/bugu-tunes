import { describe, expect, it } from "vitest";
import {
  createMonophonicKeyState,
  pushMonophonicKey,
  releaseMonophonicKey,
} from "@/features/sheet/audio";

describe("monophonic key stack", () => {
  it("后按覆盖前按，松开后按的键时切回前一个仍按住的键", () => {
    const state = createMonophonicKeyState();

    expect(pushMonophonicKey(state, "A")).toBe("A");
    const firstToken = state.token;

    expect(pushMonophonicKey(state, "S")).toBe("S");
    expect(state.token).toBeGreaterThan(firstToken);
    const secondToken = state.token;

    expect(releaseMonophonicKey(state, "S")).toBe("A");
    expect(state.token).toBeGreaterThan(secondToken);

    expect(releaseMonophonicKey(state, "A")).toBeNull();
  });

  it("先松开前一个键时，当前发声的后按键不受打断", () => {
    const state = createMonophonicKeyState();

    pushMonophonicKey(state, "A");
    pushMonophonicKey(state, "S");
    const activeToken = state.token;

    expect(releaseMonophonicKey(state, "A")).toBe("S");
    expect(state.token).toBe(activeToken);
  });
});
