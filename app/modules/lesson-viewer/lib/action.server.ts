import { data } from "react-router";
import { z } from "zod";
import {
  coursePermissions,
  type Capability,
} from "~/modules/permissions/course-permissions.server";
import { db } from "~/db";
import { quizzes } from "~/db/schema";
import { eq } from "drizzle-orm";
import { toggleBookmark } from "~/lib/bookmarks.server";
import { saveNote } from "~/lib/notes.server";
import { MAX_NOTE_LENGTH } from "~/lib/notes";
import { parseFormData } from "~/lib/validation";
import { lessonRef, type LessonParams } from "./load.server";
import { markLessonComplete } from "./progress.server";
import { computeResult } from "./quiz.server";
import { runCommentIntent } from "./comment-actions.server";

const saveNoteSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write something before saving your note.")
    .max(
      MAX_NOTE_LENGTH,
      `Your note is over ${MAX_NOTE_LENGTH.toLocaleString("en")} characters, so it was not saved.`
    ),
});

/**
 * What each action intent needs: comments, Bookmarks and Notes need view;
 * progress and quizzes need take. Moderating Discussions (deleting someone
 * else's post) additionally needs manage, checked in the delete intent.
 */
const INTENT_CAPABILITY: Record<string, Capability | undefined> = {
  "create-comment": "view",
  "edit-comment": "view",
  "delete-comment": "view",
  "toggle-bookmark": "view",
  "save-note": "view",
  "mark-complete": "take",
  "submit-quiz": "take",
};

type IntentContext = { userId: number; lessonId: number };

function saveNoteIntent(
  formData: FormData,
  { userId, lessonId }: IntentContext
) {
  const parsed = parseFormData(formData, saveNoteSchema);
  if (!parsed.success) {
    return { ok: false, error: parsed.errors.body };
  }
  const saved = saveNote(db, userId, lessonId, parsed.data.body, new Date());
  if (!saved.ok) return saved;
  return { ok: true };
}

/** Form fields named "question-{questionId}" with value = optionId. */
function selectedAnswersFrom(formData: FormData) {
  const selectedAnswers: Record<number, number> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("question-")) continue;
    const questionId = Number(key.replace("question-", ""));
    const optionId = Number(value);
    if (!isNaN(questionId) && !isNaN(optionId)) {
      selectedAnswers[questionId] = optionId;
    }
  }
  return selectedAnswers;
}

function submitQuizIntent(
  formData: FormData,
  { userId, lessonId }: IntentContext
) {
  const quizId = Number(formData.get("quizId"));
  if (isNaN(quizId)) {
    throw data("Invalid quiz ID", { status: 400 });
  }
  // Scope the quiz to this lesson so a quiz elsewhere can't be reached by
  // posting its id to this route.
  const quiz = db.select().from(quizzes).where(eq(quizzes.id, quizId)).get();
  if (!quiz || quiz.lessonId !== lessonId) {
    throw data("Quiz not found", { status: 404 });
  }

  const result = computeResult(userId, quizId, selectedAnswersFrom(formData));
  if (!result) {
    throw data("Failed to score quiz", { status: 500 });
  }
  return { quizResult: result };
}

export async function runLessonAction(request: Request, params: LessonParams) {
  const formData = await request.formData();
  const intent = formData.get("intent");

  // Every intent checks its own capability here — loader guards don't protect
  // actions. The ref includes the lesson, so a lesson from another course (or
  // a malformed id) is a 404.
  const capability =
    typeof intent === "string" ? INTENT_CAPABILITY[intent] : undefined;
  if (!capability) {
    throw data("Invalid action", { status: 400 });
  }
  const ref = lessonRef(params);
  const { person } = await coursePermissions.requireCapability(
    request,
    capability,
    ref
  );
  const context = { userId: person.id, lessonId: Number(params.lessonId) };

  if (
    intent === "create-comment" ||
    intent === "edit-comment" ||
    intent === "delete-comment"
  ) {
    return runCommentIntent(intent, formData, {
      person,
      ref,
      lessonId: context.lessonId,
    });
  }
  if (intent === "toggle-bookmark") {
    const bookmarked = toggleBookmark(
      db,
      context.userId,
      context.lessonId,
      new Date()
    );
    return { ok: true, bookmarked };
  }
  if (intent === "save-note") return saveNoteIntent(formData, context);
  if (intent === "mark-complete") {
    markLessonComplete(context.userId, context.lessonId);
    return { success: true };
  }
  if (intent === "submit-quiz") return submitQuizIntent(formData, context);

  throw data("Invalid action", { status: 400 });
}
