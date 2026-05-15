import { Hono } from "hono";
import { BigQuery } from "@google-cloud/bigquery";

const PROJECT = process.env.GCP_PROJECT_ID!;
const DATASET = process.env.GCP_DATASET_ID || "classroom_grader";

const bq = new BigQuery({ projectId: PROJECT });

function normalize(row: any) {
  if (!row) return row;
  const out: Record<string, any> = {};
  for (const k of Object.keys(row)) {
    out[k] = row[k]?.value ?? row[k];
  }
  return out;
}

function teacherFilter(teacher: string) {
  return `
    EXISTS (
      SELECT 1 FROM \`${PROJECT}.${DATASET}.submissions\` sub
      JOIN \`${PROJECT}.${DATASET}.assignments\` a ON sub.assignment_id = a.assignment_id
      JOIN \`${PROJECT}.${DATASET}.courses\` c ON a.course_id = c.course_id
      WHERE c.teacher_id = '${teacher}' AND sub.student_id = s.student_id
    )
  `;
}

function courseFilter(course: string) {
  if (!course) return "";
  return `
    AND EXISTS (
      SELECT 1 FROM \`${PROJECT}.${DATASET}.submissions\` sub
      JOIN \`${PROJECT}.${DATASET}.assignments\` a ON sub.assignment_id = a.assignment_id
      WHERE sub.student_id = s.student_id AND a.course_id = '${course}'
    )
  `;
}

export const stats = new Hono()
  .get("/courses", async (c) => {
    const teacher = c.req.header("x-teacher") || "";
    const [rows] = await bq.query(`
      SELECT DISTINCT course_id, name FROM \`${PROJECT}.${DATASET}.courses\`
      WHERE teacher_id = '${teacher}'
      ORDER BY name
    `);
    return c.json(rows);
  })
  .get("/student-performance", async (c) => {
    const teacher = c.req.header("x-teacher") || "";
    const course = c.req.header("x-course") || "";
    const [rows] = await bq.query(`
      SELECT * FROM \`${PROJECT}.${DATASET}.v_student_performance\` s
      WHERE ${teacherFilter(teacher)} ${courseFilter(course)}
    `);
    return c.json(rows);
  })
  .get("/assignment-stats", async (c) => {
    const teacher = c.req.header("x-teacher") || "";
    const course = c.req.header("x-course") || "";
    const courseClause = course ? `AND a.course_id = '${course}'` : "";
    const [rows] = await bq.query(`
      SELECT s.*, COALESCE(t.total_count, 0) AS total_submissions
      FROM \`${PROJECT}.${DATASET}.v_assignment_stats\` s
      LEFT JOIN (
        SELECT assignment_id, COUNT(*) AS total_count
        FROM \`${PROJECT}.${DATASET}.submissions\`
        GROUP BY assignment_id
      ) t ON s.assignment_id = t.assignment_id
      WHERE EXISTS (
        SELECT 1 FROM \`${PROJECT}.${DATASET}.assignments\` a
        JOIN \`${PROJECT}.${DATASET}.courses\` c ON a.course_id = c.course_id
        WHERE c.teacher_id = '${teacher}' AND a.assignment_id = s.assignment_id ${courseClause}
      )
    `);
    return c.json(rows);
  })
  .get("/grade-distribution", async (c) => {
    const teacher = c.req.header("x-teacher") || "";
    const course = c.req.header("x-course") || "";
    const courseClause = course ? `AND a.course_id = '${course}'` : "";
    const [rows] = await bq.query(`
      SELECT * FROM \`${PROJECT}.${DATASET}.v_grade_distribution\` d
      WHERE EXISTS (
        SELECT 1 FROM \`${PROJECT}.${DATASET}.assignments\` a
        JOIN \`${PROJECT}.${DATASET}.courses\` c ON a.course_id = c.course_id
        WHERE c.teacher_id = '${teacher}' AND a.title = d.assignment_title ${courseClause}
      )
      ORDER BY d.assignment_title, d.score_bucket
    `);
    return c.json(rows);
  })
  .get("/student/:id", async (c) => {
    const teacher = c.req.header("x-teacher") || "";
    const studentId = c.req.param("id");
    const [rows] = await bq.query(`
      SELECT s.student_id, s.name,
             COUNT(b.submission_id) AS submissions_graded,
             ROUND(AVG(SAFE_DIVIDE(b.score, b.max_score)) * 100, 2) AS avg_pct
      FROM \`${PROJECT}.${DATASET}.students\` s
      LEFT JOIN \`${PROJECT}.${DATASET}.submissions\` sr ON s.student_id = sr.student_id
      LEFT JOIN \`${PROJECT}.${DATASET}.v_best_grades\` b ON sr.submission_id = b.submission_id
      WHERE s.student_id = '${studentId}'
      GROUP BY s.student_id, s.name
    `);
    const student = rows?.[0] || { student_id: studentId, name: studentId, email: "", submissions_graded: 0, avg_pct: 0 };

    const [subs] = await bq.query(`
      SELECT title, submitted_at, score, max, feedback FROM (
        SELECT a.title, sr.submitted_at, g.score, g.max_score AS max, g.feedback,
               ROW_NUMBER() OVER (PARTITION BY sr.submission_id ORDER BY g.score DESC) AS rn
        FROM \`${PROJECT}.${DATASET}.submissions\` sr
        JOIN \`${PROJECT}.${DATASET}.assignments\` a ON sr.assignment_id = a.assignment_id
        JOIN \`${PROJECT}.${DATASET}.courses\` c ON a.course_id = c.course_id
        JOIN \`${PROJECT}.${DATASET}.ai_grading\` g ON sr.submission_id = g.submission_id
        WHERE sr.student_id = '${studentId}' AND c.teacher_id = '${teacher}'
      ) WHERE rn = 1
      ORDER BY submitted_at DESC
    `);

    return c.json({ ...normalize(student), submissions: subs.map(normalize) });
  })
  .get("/assignment/:id", async (c) => {
    const teacher = c.req.header("x-teacher") || "";
    const id = c.req.param("id");
    const [assn] = await bq.query(`
      SELECT * FROM \`${PROJECT}.${DATASET}.assignments\` a
      JOIN \`${PROJECT}.${DATASET}.courses\` c ON a.course_id = c.course_id
      WHERE a.assignment_id = '${id}' AND c.teacher_id = '${teacher}'
    `);
    const assignment = assn?.[0]
      ? normalize(assn[0])
      : { assignment_id: id, title: id, description: "", max_score: 0, due_date: "" };

    const [subs] = await bq.query(`
      SELECT student_id, student_name, submitted_at, score, max, feedback, due_date FROM (
        SELECT sr.student_id, s.name AS student_name, sr.submitted_at,
               g.score, g.max_score AS max, g.feedback, a2.due_date,
               ROW_NUMBER() OVER (PARTITION BY sr.submission_id ORDER BY g.score DESC) AS rn
        FROM \`${PROJECT}.${DATASET}.submissions\` sr
        JOIN \`${PROJECT}.${DATASET}.students\` s ON sr.student_id = s.student_id
        JOIN \`${PROJECT}.${DATASET}.ai_grading\` g ON sr.submission_id = g.submission_id
        JOIN \`${PROJECT}.${DATASET}.assignments\` a2 ON sr.assignment_id = a2.assignment_id
        JOIN \`${PROJECT}.${DATASET}.courses\` c2 ON a2.course_id = c2.course_id
        WHERE sr.assignment_id = '${id}' AND c2.teacher_id = '${teacher}'
      ) WHERE rn = 1
      ORDER BY submitted_at DESC
    `);
    const [total] = await bq.query(`
      SELECT COUNT(*) AS count FROM \`${PROJECT}.${DATASET}.submissions\` WHERE assignment_id = '${id}'
    `);

    const [dist] = await bq.query(`
      SELECT g.score, g.max_score FROM \`${PROJECT}.${DATASET}.submissions\` sr
      JOIN \`${PROJECT}.${DATASET}.ai_grading\` g ON sr.submission_id = g.submission_id
      WHERE sr.assignment_id = '${id}'
        AND g.score = (SELECT MAX(score) FROM \`${PROJECT}.${DATASET}.ai_grading\` WHERE submission_id = sr.submission_id)
    `);

    const buckets = [
      { bucket: "0-25%", student_count: 0 },
      { bucket: "25-50%", student_count: 0 },
      { bucket: "50-75%", student_count: 0 },
      { bucket: "75-100%", student_count: 0 },
    ];
    for (const r of dist) {
      const pct = normalize(r).score / normalize(r).max_score * 100;
      if (pct < 25) buckets[0].student_count++;
      else if (pct < 50) buckets[1].student_count++;
      else if (pct < 75) buckets[2].student_count++;
      else buckets[3].student_count++;
    }

    return c.json({ ...assignment, submissions: subs.map(normalize), total_students: total?.[0]?.count ?? 0, distribution: buckets });
  });
