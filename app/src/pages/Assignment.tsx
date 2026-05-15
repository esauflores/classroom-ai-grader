import { useParams, Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../auth";
import { fetchAssignment } from "../api";
import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, ResponsiveContainer, Cell } from "recharts";

const COLORS = ["#fca5a5", "#fcd34d", "#86d6a0", "#34d399"];

const DEFAULT = {
  title: "",
  description: "",
  max_score: 0,
  due_date: "",
  total_students: 0,
  distribution: [] as { bucket: string; student_count: number }[],
  submissions: [] as { student_id: string; student_name: string; submitted_at: string; score: number; max: number; feedback: string; due_date: string }[],
};

export default function Assignment() {
  const { id } = useParams<{ id: string }>();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<typeof DEFAULT>(DEFAULT);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      const res = await fetchAssignment(id);
      if (res) setData(res);
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Loading…</div>;

  const graded = data.submissions.filter((s) => s.score != null).length;
  const late = data.submissions.filter(
    (s) => s.submitted_at && s.due_date && s.submitted_at > s.due_date,
  ).length;
  const avg =
    graded > 0
      ? data.submissions.filter((s) => s.score != null).reduce((sum, s) => sum + (s.score / s.max) * 100, 0) / graded
      : 0;

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-6">
        <Link to="/stats" className="text-sm text-gray-400 hover:text-gray-600 transition-colors">
          ← Back to stats
        </Link>
        <button
          onClick={() => {
            logout();
            navigate("/login");
          }}
          className="text-sm text-gray-400 hover:text-red-500 transition-colors"
        >
          Log out
        </button>
      </div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <h1 className="text-2xl font-medium text-gray-900">{data.title || id}</h1>
        <p className="text-sm text-gray-500 mt-1">{data.description}</p>
      </motion.div>

      <div className="grid grid-cols-4 gap-3 my-8">
        {[
          { label: "Max Score", val: data.max_score },
          { label: "Graded", val: `${graded} / ${data.total_students || "—"}` },
          { label: "Avg", val: `${avg.toFixed(0)}%` },
          { label: "Late", val: late },
        ].map((s) => (
          <div key={s.label} className="bg-white border border-gray-100 rounded-xl px-4 py-3 shadow-sm">
            <div className="text-xs text-gray-400 uppercase tracking-wide mb-1">{s.label}</div>
            <div className={`text-lg font-semibold ${s.label === "Late" && late > 0 ? "text-red-500" : "text-gray-900"}`}>
              {s.val}
            </div>
          </div>
        ))}
      </div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <h1 className="text-2xl font-medium text-gray-900">{data.title || id}</h1>
        <p className="text-sm text-gray-500 mt-1">{data.description}</p>
      </motion.div>

      <div className="grid grid-cols-3 gap-3 my-8">
        {[
          { label: "Max Score", val: data.max_score },
          { label: "Submissions", val: `${graded} / ${data.total_students || "—"}` },
          { label: "Avg Score", val: `${avg.toFixed(0)}%` },
        ].map((s) => (
          <div key={s.label} className="bg-white border border-gray-100 rounded-xl px-5 py-4 shadow-sm">
            <div className="text-xs text-gray-400 uppercase tracking-wide mb-1">{s.label}</div>
            <div className="text-xl font-semibold text-gray-900">{s.val}</div>
          </div>
        ))}
      </div>

      {/* Grade Distribution */}
      {data.distribution.length > 0 && (
        <div className="mb-10">
          <h2 className="text-sm font-medium text-gray-700 mb-4">Grade Distribution</h2>
          <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm">
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={data.distribution} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                <XAxis dataKey="bucket" tick={{ fontSize: 12, fill: "#6b7280" }} axisLine={{ stroke: "#e5e7eb" }} tickLine={false} />
                <Bar dataKey="student_count" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {data.distribution.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <h2 className="text-sm font-medium text-gray-700 mb-6">Submissions ({graded})</h2>
      <div className="space-y-6">
        {data.submissions.map((sub, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 * i, duration: 0.3 }}
            className="bg-white border rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-medium text-gray-500">{i + 1}</span>
                <Link to={`/stats/student/${sub.student_id}`} className="text-sm font-medium text-gray-800 hover:text-blue-600 hover:underline transition-colors">
                  {sub.student_name || sub.student_id}
                </Link>
                {sub.submitted_at && sub.due_date && sub.submitted_at > sub.due_date && (
                  <span className="text-xs bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-medium border border-red-100">
                    Late
                  </span>
                )}
              </div>
              <span className={`text-sm font-semibold ${sub.score >= 85 ? "text-emerald-600" : sub.score >= 70 ? "text-amber-600" : "text-red-500"}`}>
                {sub.score} / {sub.max}
              </span>
            </div>
            <Truncated text={sub.feedback || ""} words={50} />
            <p className="text-xs text-gray-400 mt-3 ml-11">Submitted {sub.submitted_at}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function Truncated({ text, words }: { text: string; words: number }) {
  const [expanded, setExpanded] = useState(false);
  const all = text.split(/\s+/);
  const trunc = all.slice(0, words).join(" ");
  const isLong = all.length > words;
  return (
    <p className="text-sm text-gray-600 leading-relaxed ml-11">
      {expanded ? text : trunc}
      {isLong && (
        <button onClick={() => setExpanded(!expanded)} className="ml-1 text-gray-400 hover:text-gray-600 text-xs underline transition-colors">
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </p>
  );
}
