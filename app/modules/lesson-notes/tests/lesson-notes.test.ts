import { describe, expect, it } from "vitest";
import { noteDraftStatus } from "~/modules/lesson-notes";
import { MAX_NOTE_LENGTH } from "~/lib/notes";

describe("noteDraftStatus", () => {
  it("cannot save an empty first note", () => {
    const status = noteDraftStatus("", null);
    expect(status).toEqual({
      length: 0,
      max: MAX_NOTE_LENGTH,
      tooLong: false,
      empty: true,
      unsaved: false,
      canSave: false,
    });
  });

  it("treats whitespace as empty, as the server does", () => {
    const status = noteDraftStatus("   \n ", null);
    expect(status.empty).toBe(true);
    expect(status.length).toBe(0);
    expect(status.canSave).toBe(false);
  });

  it("can save a new note with text", () => {
    const status = noteDraftStatus("Generics are like parameters", null);
    expect(status.length).toBe(28);
    expect(status.unsaved).toBe(true);
    expect(status.canSave).toBe(true);
  });

  it("has nothing to save when the draft matches the saved note", () => {
    const status = noteDraftStatus("Saved text", "Saved text");
    expect(status.unsaved).toBe(false);
    expect(status.canSave).toBe(false);
  });

  it("ignores surrounding whitespace when comparing with the saved note", () => {
    expect(noteDraftStatus("Saved text  \n", "Saved text").unsaved).toBe(false);
  });

  it("can save an edit to a saved note", () => {
    const status = noteDraftStatus("Saved text, edited", "Saved text");
    expect(status.unsaved).toBe(true);
    expect(status.canSave).toBe(true);
  });

  it("allows a note of exactly the limit", () => {
    const status = noteDraftStatus("a".repeat(MAX_NOTE_LENGTH), null);
    expect(status.tooLong).toBe(false);
    expect(status.canSave).toBe(true);
  });

  it("refuses a note one character over the limit", () => {
    const status = noteDraftStatus("a".repeat(MAX_NOTE_LENGTH + 1), null);
    expect(status.length).toBe(MAX_NOTE_LENGTH + 1);
    expect(status.tooLong).toBe(true);
    expect(status.canSave).toBe(false);
  });

  it("does not count surrounding whitespace towards the limit", () => {
    const draft = `  ${"a".repeat(MAX_NOTE_LENGTH)}  `;
    expect(noteDraftStatus(draft, null).tooLong).toBe(false);
  });
});
