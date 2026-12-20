import {
  calculateWatchProgress,
  getLastWatchPosition,
  getLessonProgress,
  getLessonProgressForCourse,
  markLessonInProgress,
} from "./progress.server";

type CourseOutline = {
  modules: Array<{
    id: number;
    title: string;
    lessons: Array<{ id: number; title: string; moduleId: number }>;
  }>;
};

type FlatLesson = {
  id: number;
  title: string;
  moduleId: number;
  moduleTitle: string;
};

function flattenCourseLessons(course: CourseOutline): FlatLesson[] {
  const flat: FlatLesson[] = [];
  for (const mod of course.modules) {
    for (const lesson of mod.lessons) {
      flat.push({
        id: lesson.id,
        title: lesson.title,
        moduleId: mod.id,
        moduleTitle: mod.title,
      });
    }
  }
  return flat;
}

export function curriculumOf(course: CourseOutline) {
  return course.modules.map((m) => ({
    id: m.id,
    title: m.title,
    lessons: m.lessons.map((l) => ({
      id: l.id,
      title: l.title,
    })),
  }));
}

/** The lessons either side of this one, across module boundaries. */
export function neighbours(course: CourseOutline, lessonId: number) {
  const allLessons = flattenCourseLessons(course);
  const currentIndex = allLessons.findIndex((l) => l.id === lessonId);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;
  return { prevLesson, nextLesson };
}

/**
 * Marks the lesson in progress and reads the person's progress through the
 * course and the video. Progress is recorded only for people who can take the
 * course, so a Student under a Country Lock gets none.
 */
export function progressFor(
  userId: number | null,
  canTake: boolean,
  lesson: {
    id: number;
    moduleCourseId: number;
    videoUrl: string | null;
    durationMinutes: number | null;
  }
) {
  const lessonProgressMap: Record<number, string> = {};
  const progress = {
    lessonStatus: null as string | null,
    lastWatchPosition: 0,
    watchProgress: 0,
    lessonProgressMap,
  };
  if (!userId || !canTake) return progress;

  markLessonInProgress(userId, lesson.id);
  progress.lessonStatus = getLessonProgress(userId, lesson.id)?.status ?? null;

  for (const record of getLessonProgressForCourse(
    userId,
    lesson.moduleCourseId
  )) {
    lessonProgressMap[record.lessonId] = record.status;
  }

  if (lesson.videoUrl) {
    progress.lastWatchPosition = getLastWatchPosition(userId, lesson.id);
    const videoDurationSeconds = (lesson.durationMinutes ?? 0) * 60;
    if (videoDurationSeconds > 0) {
      progress.watchProgress = calculateWatchProgress(
        userId,
        lesson.id,
        videoDurationSeconds
      );
    }
  }
  return progress;
}
