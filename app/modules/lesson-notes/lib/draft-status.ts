import { MAX_NOTE_LENGTH } from "~/lib/notes";

export type NoteDraftStatus = {
  /** Characters the server will count: it trims before it checks the limit. */
  length: number;
  max: number;
  tooLong: boolean;
  empty: boolean;
  /** The draft differs from the body the Student last saved. */
  unsaved: boolean;
  canSave: boolean;
};

export function draftStatus(
  draft: string,
  savedBody: string | null
): NoteDraftStatus {
  const length = draft.trim().length;
  const tooLong = length > MAX_NOTE_LENGTH;
  const empty = length === 0;
  // The server trims before it stores, so a saved body has no outer whitespace.
  const unsaved = draft.trim() !== (savedBody ?? "");

  return {
    length,
    max: MAX_NOTE_LENGTH,
    tooLong,
    empty,
    unsaved,
    canSave: unsaved && !empty && !tooLong,
  };
}
