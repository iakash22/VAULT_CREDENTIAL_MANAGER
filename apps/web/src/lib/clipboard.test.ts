import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCopiedSecret, copyWithAutoClear, RETURN_GRACE_MS } from "./clipboard";

describe("clearing the clipboard", () => {
  let clipboard = "";
  let focused = true;
  const ask = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    clipboard = "";
    focused = true;
    ask.mockClear();
    vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText: async (text: string) => {
          if (!focused) {
            throw new Error("Document is not focused");
          }
          clipboard = text;
        },
      },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const comeBack = async () => {
    focused = true;
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(0);
  };

  it("clears after the delay", async () => {
    await copyWithAutoClear("secret", 30_000, ask);
    await vi.advanceTimersByTimeAsync(29_000);
    expect(clipboard).toBe("secret");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(clipboard).toBe("");
  });

  it("clears on a quick return if the page was in the background", async () => {
    await copyWithAutoClear("secret", 30_000, ask);
    focused = false;
    await vi.advanceTimersByTimeAsync(40_000);
    expect(clipboard).toBe("secret");
    await comeBack();
    expect(clipboard).toBe("");
    expect(ask).not.toHaveBeenCalled();
  });

  it("asks instead of erasing something copied since", async () => {
    await copyWithAutoClear("secret", 30_000, ask);
    focused = false;
    await vi.advanceTimersByTimeAsync(30_000 + RETURN_GRACE_MS + 1);
    clipboard = "a paragraph from elsewhere";
    await comeBack();
    expect(clipboard).toBe("a paragraph from elsewhere");
    expect(ask).toHaveBeenCalledTimes(1);
    await comeBack();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("clears at once when asked, and only once", async () => {
    await copyWithAutoClear("secret", 30_000, ask);
    clearCopiedSecret();
    await vi.advanceTimersByTimeAsync(0);
    expect(clipboard).toBe("");
    clipboard = "later";
    await vi.advanceTimersByTimeAsync(60_000);
    expect(clipboard).toBe("later");
  });
});
