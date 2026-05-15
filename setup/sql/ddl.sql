CREATE OR REPLACE TABLE `classroom_grader.teachers` (
  teacher_id STRING NOT NULL,
  name       STRING,
  token_key  STRING NOT NULL
);

CREATE OR REPLACE TABLE `classroom_grader.courses` (
  course_id   STRING NOT NULL,
  name        STRING,
  teacher_id  STRING NOT NULL
);

CREATE OR REPLACE TABLE `classroom_grader.students` (
  student_id   STRING    NOT NULL,
  name         STRING    NOT NULL,
  created_at   TIMESTAMP NOT NULL
);

CREATE OR REPLACE TABLE `classroom_grader.assignments` (
  assignment_id STRING    NOT NULL,
  course_id     STRING    NOT NULL,
  title         STRING    NOT NULL,
  description   STRING    NOT NULL,
  max_score     INTEGER   NOT NULL,
  rubric        STRING    NOT NULL,
  due_date      TIMESTAMP
);

CREATE OR REPLACE TABLE `classroom_grader.submissions` (
  submission_id STRING    NOT NULL,
  student_id    STRING    NOT NULL,
  assignment_id STRING    NOT NULL,
  source_uris   ARRAY<STRING>,
  submitted_at  TIMESTAMP NOT NULL
);

CREATE OR REPLACE TABLE `classroom_grader.ai_grading` (
  result_id           STRING    NOT NULL,
  submission_id       STRING    NOT NULL,
  score               FLOAT64   NOT NULL,
  max_score           INTEGER   NOT NULL,
  feedback            STRING    NOT NULL,
  rubric_breakdown    STRING    NOT NULL,
  model_used          STRING    NOT NULL,
  processing_time_ms  INTEGER   NOT NULL,
  graded_at           TIMESTAMP NOT NULL,
  sub_submitted_at    TIMESTAMP
);
