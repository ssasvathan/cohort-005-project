import { loadLessonPage, type LessonParams } from "./lib/load.server";
import { runLessonAction } from "./lib/action.server";

export type { LessonParams };

/**
 * Everything the Lesson page shows. Someone who cannot view the content gets
 * the `locked` view: the outline and the reason, never the body. Throws a 404
 * for an unknown course or lesson, or a lesson from another course.
 */
export function lessonPage(request: Request, params: LessonParams) {
  return loadLessonPage(request, params);
}

export type LessonPageData = Awaited<ReturnType<typeof lessonPage>>;
export type LockedLessonData = Extract<LessonPageData, { view: "locked" }>;
export type FullLessonData = Extract<LessonPageData, { view: "full" }>;

/**
 * Runs one Lesson page form intent (comments, Bookmark, Note, progress,
 * quiz), checking the capability that intent needs before it acts.
 */
export function lessonAction(request: Request, params: LessonParams) {
  return runLessonAction(request, params);
}
