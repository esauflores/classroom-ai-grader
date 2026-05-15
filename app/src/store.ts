import { create } from "zustand";
import { fetchStudentPerformance, fetchAssignmentStats, fetchGradeDistribution, fetchCourses } from "./api";
import type { StudentPerf, AssignStats, GradeDist } from "./api";

interface AppState {
  students: StudentPerf[];
  assignments: AssignStats[];
  distribution: GradeDist[];
  courses: { course_id: string; name: string }[];
  loading: boolean;
  error: string | null;
  load: () => Promise<void>;
}

export const useStore = create<AppState>((set) => ({
  students: [],
  assignments: [],
  distribution: [],
  courses: [],
  loading: false,
  error: null,
  load: async () => {
    set({ loading: true, error: null });
    try {
      const [students, assignments, distribution, courses] = await Promise.all([
        fetchStudentPerformance(),
        fetchAssignmentStats(),
        fetchGradeDistribution(),
        fetchCourses(),
      ]);
      set({ students, assignments, distribution, courses, loading: false });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },
}));
