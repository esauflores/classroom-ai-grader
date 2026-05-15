import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import { useStore } from "../store";
import { useAuth } from "../auth";
import { setCourse } from "../api";
import { BarChart, Bar, XAxis, ResponsiveContainer } from "recharts";

const row: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: (i) => ({ opacity: 1, y: 0, transition: { delay: 0.03 * (i as number), duration: 0.25 } }),
};

export default function Stats() {
  const { students, assignments, distribution, courses, loading, error, load } = useStore();
  const { email, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"students" | "assignments">("students");
  const [selectedCourse, setSelectedCourse] = useState("");

  const initialized = useRef(false);

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (courses.length > 0 && !initialized.current) {
      initialized.current = true;
      setSelectedCourse(courses[0].course_id);
      setCourse(courses[0].course_id);
      load();
    }
  }, [courses]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCourseChange = (courseId: string) => {
    setSelectedCourse(courseId);
    setCourse(courseId);
    load();
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <p className="text-red-500 text-sm font-medium">Failed to load data</p>
          <p className="text-gray-400 text-xs mt-1">{error}</p>
          <button onClick={load} className="mt-3 text-sm text-blue-600 hover:underline">
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Loading…</div>;

  const atRisk = [...students].sort((a, b) => a.avg_score - b.avg_score).slice(0, 3);
  const top = [...students].sort((a, b) => b.avg_score - a.avg_score).slice(0, 3);

  const totalGraded = assignments.reduce((s, a) => s + a.submissions_graded, 0);
  const avgPct = students.length ? (students.reduce((s, u) => s + u.avg_pct, 0) / students.length).toFixed(0) : "—";

  return (
    <div className="max-w-5xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-2xl font-medium text-gray-900 tracking-tight">Classroom Grader</h1>
          <p className="text-sm text-gray-500 mt-1">AI grading insights for your courses</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-400 hidden sm:inline">{email}</span>
          <button onClick={handleLogout} className="text-sm text-gray-400 hover:text-red-500 transition-colors">
            Log out
          </button>
        </div>
      </div>

      {courses.length > 0 ? (
        <div className="mb-6">
          <select
            value={selectedCourse}
            onChange={(e) => handleCourseChange(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-300"
          >
            {courses.map((c) => (
              <option key={c.course_id} value={c.course_id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="mb-6">
          <p className="text-sm text-gray-400">No courses yet — create a new course in Google Classroom.</p>
        </div>
      )}

      {/* Quick Stats */}
      <div className="grid grid-cols-3 gap-3 mb-10">
        {[
          { label: "Students", val: students.length },
          { label: "AI Graded", val: totalGraded },
          { label: "Avg Score", val: `${avgPct}%` },
        ].map((s) => (
          <div key={s.label} className="bg-white border border-gray-100 rounded-xl px-5 py-4 shadow-sm">
            <div className="text-xs text-gray-400 uppercase tracking-wide mb-1">{s.label}</div>
            <div className="text-2xl font-semibold text-gray-900">{s.val}</div>
          </div>
        ))}
      </div>

      {/* At-Risk & Top */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
        <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm">
          <h2 className="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-400" />
            Needs Attention
          </h2>
          {atRisk.map((s) => (
            <div
              key={s.student_name}
              className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0"
            >
              <Link
                to={`/stats/student/${s.student_id}`}
                className="text-sm text-gray-700 hover:text-blue-600 hover:underline transition-colors"
              >
                {s.student_name}
              </Link>
              <span className="text-sm font-medium text-red-500">{s.avg_score?.toFixed(0)}%</span>
            </div>
          ))}
        </div>
        <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm">
          <h2 className="text-sm font-medium text-gray-700 mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Top Performers
          </h2>
          {top.map((s) => (
            <div
              key={s.student_name}
              className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0"
            >
              <Link
                to={`/stats/student/${s.student_id}`}
                className="text-sm text-gray-700 hover:text-blue-600 hover:underline transition-colors"
              >
                {s.student_name}
              </Link>
              <span className="text-sm font-medium text-emerald-600">{s.avg_score?.toFixed(0)}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Tab: Students / Assignments */}
      <div className="flex gap-1 mb-4 bg-gray-100 rounded-lg p-1 w-fit">
        {(["students", "assignments"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === tab ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {tab === "students" ? "Students" : "Assignments"}
          </button>
        ))}
      </div>

      <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden mb-10">
        <AnimatePresence mode="wait">
          {activeTab === "students" ? (
            <motion.table
              key="students"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full"
            >
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    Student
                  </th>
                  <th className="text-center py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    AI Graded
                  </th>
                  <th className="text-center py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    Avg Score
                  </th>
                  <th className="text-center py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">%</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s, i) => (
                  <motion.tr
                    key={s.student_name}
                    custom={i}
                    variants={row}
                    initial="hidden"
                    animate="visible"
                    className="border-b border-gray-50 hover:bg-gray-50/50"
                  >
                    <td className="py-3 px-5 text-sm text-gray-800">
                      <Link
                        to={`/stats/student/${s.student_id}`}
                        className="hover:text-blue-600 hover:underline transition-colors"
                      >
                        {s.student_name}
                      </Link>
                    </td>
                    <td className="py-3 px-5 text-center text-sm text-gray-500">{s.submissions_graded}</td>
                    <td className="py-3 px-5 text-center text-sm text-gray-700">{s.avg_score?.toFixed(1)}</td>
                    <td className="py-3 px-5 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 text-sm font-medium ${
                          s.avg_pct >= 85 ? "text-emerald-600" : s.avg_pct >= 70 ? "text-amber-600" : "text-red-500"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            s.avg_pct >= 85 ? "bg-emerald-400" : s.avg_pct >= 70 ? "bg-amber-400" : "bg-red-400"
                          }`}
                        />
                        {s.avg_pct?.toFixed(0)}%
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </motion.table>
          ) : (
            <motion.table
              key="assignments"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full"
            >
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    Assignment
                  </th>
                  <th className="text-center py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    AI Graded
                  </th>
                  <th className="text-center py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    Avg
                  </th>
                  <th className="text-center py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    Min
                  </th>
                  <th className="text-center py-3 px-5 text-xs text-gray-400 font-medium uppercase tracking-wide">
                    Max
                  </th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((a, i) => (
                  <motion.tr
                    key={a.assignment_title}
                    custom={i}
                    variants={row}
                    initial="hidden"
                    animate="visible"
                    className="border-b border-gray-50 hover:bg-gray-50/50"
                  >
                    <td className="py-3 px-5 text-sm text-gray-800">
                      <Link
                        to={`/stats/assignment/${a.assignment_id}`}
                        className="hover:text-blue-600 hover:underline transition-colors"
                      >
                        {a.assignment_title}
                      </Link>
                    </td>
                    <td className="py-3 px-5 text-center text-sm text-gray-500">
                      {a.submissions_graded} / {a.total_submissions}
                    </td>
                    <td className="py-3 px-5 text-center text-sm text-gray-700">{a.avg_score?.toFixed(1)}</td>
                    <td className="py-3 px-5 text-center text-sm text-gray-500">{a.min_score?.toFixed(0)}</td>
                    <td className="py-3 px-5 text-center text-sm text-gray-500">{a.max_score?.toFixed(0)}</td>
                  </motion.tr>
                ))}
              </tbody>
            </motion.table>
          )}
        </AnimatePresence>
      </div>

      {/* Grade Distribution */}
      <h2 className="text-sm font-medium text-gray-700 mb-4">Grade Distribution</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
        {Object.entries(
          distribution.reduce(
            (acc, d) => {
              (acc[d.assignment_title] ??= []).push(d);
              return acc;
            },
            {} as Record<string, typeof distribution>,
          ),
        ).map(([title, dists]) => (
          <div key={title} className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
            <p className="text-xs text-gray-500 mb-3 truncate">{title}</p>
            <ResponsiveContainer width="100%" height={120}>
              <BarChart
                data={dists.sort((a, b) => a.score_bucket - b.score_bucket)}
                margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
              >
                <XAxis dataKey="score_bucket" hide />
                <Bar dataKey="student_count" fill="#7c8db5" radius={[2, 2, 0, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
            <div className="flex justify-center gap-2 mt-1 text-[10px] text-gray-400">
              {dists
                .sort((a, b) => a.score_bucket - b.score_bucket)
                .map((d) => (
                  <span key={d.score_bucket}>{d.score_bucket}</span>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
