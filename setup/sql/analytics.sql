CREATE OR REPLACE VIEW `classroom_grader.v_best_grades` AS
SELECT submission_id, MAX(score) AS score, MAX(max_score) AS max_score
FROM `classroom_grader.ai_grading`
GROUP BY submission_id;

CREATE OR REPLACE VIEW `classroom_grader.v_student_performance` AS
SELECT
  s.student_id,
  s.name                                 AS student_name,
  COUNT(b.submission_id)                 AS submissions_graded,
  ROUND(AVG(b.score), 2)                 AS avg_score,
  ROUND(AVG(SAFE_DIVIDE(b.score, b.max_score)) * 100, 2) AS avg_pct
FROM `classroom_grader.students` s
LEFT JOIN `classroom_grader.submissions` sr ON s.student_id = sr.student_id
LEFT JOIN `classroom_grader.v_best_grades` b ON sr.submission_id = b.submission_id
GROUP BY s.student_id, s.name;

CREATE OR REPLACE VIEW `classroom_grader.v_assignment_stats` AS
SELECT
  a.assignment_id,
  a.title                                AS assignment_title,
  COUNT(b.submission_id)                 AS submissions_graded,
  ROUND(AVG(b.score), 2)                 AS avg_score,
  ROUND(MIN(b.score), 2)                 AS min_score,
  ROUND(MAX(b.score), 2)                 AS max_score,
  ROUND(STDDEV(b.score), 2)              AS stddev_score
FROM `classroom_grader.assignments` a
LEFT JOIN `classroom_grader.submissions` sr ON a.assignment_id = sr.assignment_id
LEFT JOIN `classroom_grader.v_best_grades` b ON sr.submission_id = b.submission_id
GROUP BY a.assignment_id, a.title;

CREATE OR REPLACE VIEW `classroom_grader.v_grade_distribution` AS
SELECT
  a.title                                AS assignment_title,
  FLOOR(b.score / 10) * 10               AS score_bucket,
  COUNT(*)                               AS student_count
FROM `classroom_grader.v_best_grades` b
JOIN `classroom_grader.submissions` sr ON b.submission_id = sr.submission_id
JOIN `classroom_grader.assignments` a ON sr.assignment_id = a.assignment_id
GROUP BY a.title, score_bucket
ORDER BY a.title, score_bucket;
