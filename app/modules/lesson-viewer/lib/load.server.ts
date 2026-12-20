import { data } from "react-router";
import {
  coursePermissions,
  type CourseRef,
  type DenialReason,
} from "~/modules/permissions/course-permissions.server";
import { db } from "~/db";
import { isBookmarked } from "~/lib/bookmarks.server";
import { getNote } from "~/lib/notes.server";
import { renderMarkdown } from "~/lib/markdown.server";
import {
  getCourseWithDetails,
  getLessonById,
  getModuleById,
  getUserById,
} from "./queries.server";
import { getLessonThread, renderThread } from "./thread.server";
import { lessonQuiz } from "./quiz.server";
import { curriculumOf, neighbours, progressFor } from "./lesson-parts.server";

export type LessonParams = { slug: string; lessonId: string };

/**
 * The course named by this route's slug, through this lesson. A lesson in
 * another course, or a malformed lesson id, counts as not found.
 */
export function lessonRef(params: LessonParams): CourseRef {
  return { slug: params.slug, lessonId: params.lessonId };
}

async function resolveLesson(request: Request, params: LessonParams) {
  // Not found covers an unknown course, a malformed lesson id, and a lesson
  // from another course.
  const decisions = await coursePermissions.getCourseDecisions(
    request,
    lessonRef(params)
  );
  if (!decisions.found) {
    throw data("Lesson not found", { status: 404 });
  }

  const lessonId = Number(params.lessonId);
  const courseWithDetails = getCourseWithDetails(decisions.course.id);
  const lesson = getLessonById(lessonId);
  const mod = lesson ? getModuleById(lesson.moduleId) : undefined;
  if (!courseWithDetails || !lesson || !mod) {
    throw data("Lesson not found", { status: 404 });
  }
  return { decisions, courseWithDetails, lesson, mod };
}

export async function loadLessonPage(request: Request, params: LessonParams) {
  const { decisions, courseWithDetails, lesson, mod } = await resolveLesson(
    request,
    params
  );
  const { course, person, enrolled, view, take, manage } = decisions;
  const currentUserId = person?.id ?? null;
  const shared = {
    course: {
      id: courseWithDetails.id,
      title: courseWithDetails.title,
      slug: courseWithDetails.slug,
    },
    curriculum: curriculumOf(courseWithDetails),
    module: { id: mod.id, title: mod.title },
    enrolled,
  };

  // Someone who can't view the content gets the lesson's title, its module and
  // the course outline — never the body, video or quiz — plus the reason, so
  // the page can show the right call to action.
  if (!view.allowed) {
    const lockedReason: DenialReason = view.reason;
    return {
      view: "locked" as const,
      ...shared,
      lesson: { id: lesson.id, title: lesson.title },
      lockedReason,
    };
  }

  // Everything from here on is behind the can-view-content bar above:
  // comments, Bookmarks and Notes are confidential to the course.
  const note = currentUserId
    ? getNote(db, currentUserId, lesson.id)
    : undefined;
  return {
    view: "full" as const,
    ...shared,
    lesson,
    contentHtml: lesson.content ? await renderMarkdown(lesson.content) : null,
    currentUserId,
    ...neighbours(courseWithDetails, lesson.id),
    ...lessonQuiz(lesson.id, currentUserId),
    ...progressFor(currentUserId, take.allowed, {
      ...lesson,
      moduleCourseId: course.id,
    }),
    comments: await renderThread(getLessonThread(lesson.id)),
    canModerate: manage.allowed,
    instructorName: getUserById(course.instructorId)?.name ?? "your instructor",
    bookmarked: currentUserId
      ? isBookmarked(db, currentUserId, lesson.id)
      : false,
    note: note ? { body: note.body, updatedAt: note.updatedAt } : null,
  };
}
