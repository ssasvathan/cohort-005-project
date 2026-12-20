import { draftStatus, type NoteDraftStatus } from "./lib/draft-status";

export type { NoteDraftStatus };

/**
 * What the Lesson page's note editor shows for the Student's current draft:
 * the character count against the limit, whether there is anything unsaved,
 * and whether Save should be enabled. `savedBody` is the Note as last saved,
 * or null when the Student has not written one.
 */
export function noteDraftStatus(
  draft: string,
  savedBody: string | null
): NoteDraftStatus {
  return draftStatus(draft, savedBody);
}
