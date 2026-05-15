import { useParams, Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../auth";
import { fetchStudent } from "../api";
import { useEffect, useState } from "react";

const DEFAULT = {
  name: "",
  submissions_graded: 0,
  avg_pct: 0,
  submissions: [] as { title: string; submitted_at: string; score: number; max: number; feedback: string; late?: boolean }[],
};

export default function Student() {
  const { id } = useParams<{ id: string }>();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<typeof DEFAULT>(DEFAULT);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      const res = await fetchStudent(id);
      if (res) setData(res);
      setLoading(false);
    })();
  }, [id]);

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Loading student data…</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-6">
        <Link to="/stats" className="text-sm text-gray-400 hover:text-gray-600 transition-colors">
          ← Back to all students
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
        <h1 className="text-2xl font-medium text-gray-900">{data.name || id}</h1>
      </motion.div>

      <div className="grid grid-cols-2 gap-3 my-8">
        {[
          { label: "Avg Score", val: `${data.avg_pct}%` },
          { label: "Submissions", val: data.submissions_graded },
        ].map((s) => (
          <div key={s.label} className="bg-white border border-gray-100 rounded-xl px-5 py-4 shadow-sm">
            <div className="text-xs text-gray-400 uppercase tracking-wide mb-1">{s.label}</div>
            <div className="text-xl font-semibold text-gray-900">{s.val}</div>
          </div>
        ))}
      </div>

      <h2 className="text-sm font-medium text-gray-700 mb-6">Submission History</h2>
      <div className="space-y-6">
        {data.submissions.map((sub, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 * i, duration: 0.3 }}
            className="bg-white border rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow"
            style={{ borderColor: sub.late ? "#fecaca" : "#e5e7eb" }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-medium text-gray-500">
                  {i + 1}
                </span>
                <span className="text-sm font-medium text-gray-800">{sub.title || "Assignment"}</span>
                {sub.late && (
                  <span className="text-xs bg-red-50 text-red-600 px-2.5 py-0.5 rounded-full font-medium border border-red-100">
                    Late
                  </span>
                )}
              </div>
              <span
                className={`text-sm font-semibold ${
                  sub.score >= 85 ? "text-emerald-600" : sub.score >= 70 ? "text-amber-600" : "text-red-500"
                }`}
              >
                {sub.score} / {sub.max}
              </span>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed ml-11">
              <Truncated text={sub.feedback || ""} words={50} />
            </p>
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
  const truncated = all.slice(0, words).join(" ");
  const isLong = all.length > words;
  return (
    <>
      {expanded ? text : truncated}
      {isLong && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="ml-1 text-gray-400 hover:text-gray-600 text-xs underline transition-colors"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
}
