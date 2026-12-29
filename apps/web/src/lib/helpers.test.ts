import { describe, expect, it } from "vitest";
import { documentFile } from "./documentFile";
import { expiryStatus } from "./format";
import { MAX_TAGS, mergeTags } from "./tags";

describe("expiryStatus", () => {
  it("keeps the chosen day and expires when that day is over", () => {
    expect(expiryStatus("2026-12-31", new Date(2026, 11, 31, 23, 59))).toMatchObject({ expired: false });
    expect(expiryStatus("2026-12-31", new Date(2027, 0, 1, 0, 0))).toMatchObject({ expired: true });
    const day = new Date(2026, 11, 31).toLocaleDateString(undefined, { dateStyle: "medium" });
    expect(expiryStatus("2026-12-31", new Date(2026, 0, 1))?.label).toBe(`Expires ${day}`);
  });

  it("ignores anything that isn't a date", () => {
    expect(expiryStatus("")).toBeNull();
    expect(expiryStatus("soon")).toBeNull();
  });
});

describe("mergeTags", () => {
  it("adds text that was typed but not entered", () => {
    expect(mergeTags(["web"], " Production ")).toEqual(["web", "production"]);
    expect(mergeTags(["web"], "")).toEqual(["web"]);
    expect(mergeTags(["web"], "web, db,,")).toEqual(["web", "db"]);
  });

  it("stops at the server's limit", () => {
    expect(mergeTags([], Array.from({ length: 30 }, (_, index) => `t${index}`).join(","))).toHaveLength(MAX_TAGS);
  });
});

describe("documentFile", () => {
  const file = (body: string, filename?: string) => documentFile({ type: "document", body, filename } as Parameters<typeof documentFile>[0]);

  it("returns an uploaded file's own bytes", () => {
    expect(file(btoa("hello"), "a.txt")).toMatchObject({ name: "a.txt", text: "hello" });
    const binary = file(btoa("\x00\xff\xfe"), "a.bin");
    expect(Array.from(binary?.bytes ?? [])).toEqual([0, 255, 254]);
    expect(binary?.text).toBeNull();
  });

  it("leaves pasted text alone", () => {
    expect(file("aGVsbG8=")).toBeNull();
  });
});
