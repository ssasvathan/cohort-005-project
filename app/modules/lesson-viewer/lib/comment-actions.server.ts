import { data } from "react-router";
import { z } from "zod";
import {
  coursePermissions,
  type CourseRef,
} from "~/modules/permissions/course-permissions.server";
import { db } from "~/db";
import {
  createComment,
  deleteComment,
  editComment,
} from "~/lib/comments.server";
import { defaultNotifications } from "~/lib/notifications.server";
import { parseFormData } from "~/lib/validation";
import { getCommentById } from "./queries.server";

const createCommentSchema = z.object({
  intent: z.literal("create-comment"),
  body: z.string(),
  parentId: z.coerce.number().int().optional(),
});

const editCommentSchema = z.object({
  intent: z.literal("edit-comment"),
  commentId: z.coerce.number().int(),
  body: z.string(),
});

const deleteCommentSchema = z.object({
  intent: z.literal("delete-comment"),
  commentId: z.coerce.number().int(),
});

type Person = NonNullable<Parameters<typeof coursePermissions.decide>[0]>;

export type CommentIntent =
  | "create-comment"
  | "edit-comment"
  | "delete-comment";

type CommentContext = { person: Person; ref: CourseRef; lessonId: number };

/** A comment on another lesson can't be reached by posting its id here. */
function requireLessonComment(commentId: number, lessonId: number) {
  const existing = getCommentById(commentId);
  if (!existing || existing.lessonId !== lessonId) {
    throw data("Comment not found", { status: 404 });
  }
}

async function create(
  formData: FormData,
  { person, lessonId }: CommentContext
) {
  const parsed = parseFormData(formData, createCommentSchema);
  if (!parsed.success) {
    return { ok: false, error: "Enter a comment before posting." };
  }
  const created = await createComment(
    db,
    person.id,
    lessonId,
    parsed.data.parentId ?? null,
    parsed.data.body,
    new Date(),
    await defaultNotifications()
  );
  if (!created.ok) return created;
  return { ok: true };
}

function edit(formData: FormData, { person, lessonId }: CommentContext) {
  const parsed = parseFormData(formData, editCommentSchema);
  if (!parsed.success) {
    return { ok: false, error: "Enter a comment before saving." };
  }
  requireLessonComment(parsed.data.commentId, lessonId);
  const edited = editComment(
    db,
    parsed.data.commentId,
    person.id,
    parsed.data.body,
    new Date()
  );
  if (!edited.ok) return edited;
  return { ok: true };
}

async function remove(
  formData: FormData,
  { person, ref, lessonId }: CommentContext
) {
  const parsed = parseFormData(formData, deleteCommentSchema);
  if (!parsed.success) {
    return { ok: false, error: "Could not delete that comment." };
  }
  requireLessonComment(parsed.data.commentId, lessonId);
  // Anyone who can view may delete their own posts; moderating someone
  // else's takes the manage capability.
  const decisions = coursePermissions.decide(person, ref);
  const canModerate = decisions.found && decisions.manage.allowed;
  const deleted = await deleteComment(
    db,
    parsed.data.commentId,
    person.id,
    canModerate,
    new Date(),
    await defaultNotifications()
  );
  if (!deleted.ok) return deleted;
  return { ok: true };
}

const HANDLERS = {
  "create-comment": create,
  "edit-comment": edit,
  "delete-comment": remove,
};

export async function runCommentIntent(
  intent: CommentIntent,
  formData: FormData,
  context: CommentContext
) {
  try {
    return await HANDLERS[intent](formData, context);
  } catch (error) {
    // Service validation failures are user-correctable; anything thrown as a
    // Response (the 404s above) should keep bubbling.
    if (error instanceof Error) {
      return { ok: false, error: error.message };
    }
    throw error;
  }
}
