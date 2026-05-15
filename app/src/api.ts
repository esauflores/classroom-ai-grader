const API = import.meta.env.VITE_BACKEND_URL || "http://localhost:8080";

let teacher = localStorage.getItem("cg_email") || "";
let courseId = "";

export function setTeacher(email: string) {
  teacher = email;
  localStorage.setItem("cg_email", email);
}

export function setCourse(id: string) {
  courseId = id;
}

async function get<T>(path: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (teacher) headers["x-teacher"] = teacher;
  if (courseId) headers["x-course"] = courseId;
  const res = await fetch(`${API}/api/stats/${path}`, { headers });
  if (!res.ok) throw new Error(`API unavailable: ${res.status}`);
  return res.json();
}

export type StudentPerf = {
  student_id: string;
  student_name: string;
  submissions_graded: number;
  avg_score: number;
  avg_pct: number;
};
export type AssignStats = {
  assignment_id: string;
  assignment_title: string;
  submissions_graded: number;
  total_submissions: number;
  avg_score: number;
  min_score: number;
  max_score: number;
};
export type GradeDist = {
  assignment_title: string;
  score_bucket: number;
  student_count: number;
};

export function fetchStudentPerformance() {
  return get<StudentPerf[]>("student-performance");
}
export function fetchAssignmentStats() {
  return get<AssignStats[]>("assignment-stats");
}
export function fetchGradeDistribution() {
  return get<GradeDist[]>("grade-distribution");
}

export async function fetchCourses() {
  const res = await fetch(`${API}/api/stats/courses`, {
    headers: teacher ? { "x-teacher": teacher } : {},
  });
  if (!res.ok) throw new Error("API unavailable");
  return res.json() as Promise<{ course_id: string; name: string }[]>;
}

export async function fetchStudent(id: string) {
  const res = await fetch(`${API}/api/stats/student/${id}`, {
    headers: teacher ? { "x-teacher": teacher } : {},
  });
  if (!res.ok) throw new Error("API unavailable");
  return res.json();
}

export async function fetchAssignment(id: string) {
  const res = await fetch(`${API}/api/stats/assignment/${id}`, {
    headers: teacher ? { "x-teacher": teacher } : {},
  });
  if (!res.ok) throw new Error("API unavailable");
  return res.json();
}
