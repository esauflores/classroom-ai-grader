import json
import logging
import os
import time
import uuid
from datetime import datetime, timezone

from dotenv import find_dotenv, load_dotenv
from google import genai
from google.cloud import bigquery, storage
from google.genai import types

from .grading_prompt import SYSTEM_PROMPT, build_prompt
from .schemas import Grade

load_dotenv(find_dotenv())

PROJECT = os.environ.get("GCP_PROJECT_ID")
DATASET = os.environ.get("GCP_DATASET_ID", "classroom_grader")
LOCATION = os.environ.get("GCP_LOCATION", "US")
MODEL = os.environ.get("AI_MODEL", "gemini-2.5-flash")


SUBMISSIONS = f"{PROJECT}.{DATASET}.submissions"
RESULTS = f"{PROJECT}.{DATASET}.ai_grading"
ASSIGNMENTS = f"{PROJECT}.{DATASET}.assignments"


def grade_one(bq: bigquery.Client, ai: genai.Client, sub: dict, log) -> dict:
    prompt = build_prompt("", "", "")
    file_parts = []
    for uri in sub["source_uris"]:
        ext = uri.rsplit(".", 1)[-1].lower() if "." in uri else ""
        mime = {
            "py": "text/x-python",
            "sql": "text/x-sql",
            "txt": "text/plain",
            "csv": "text/csv",
            "json": "application/json",
            "md": "text/markdown",
            "html": "text/html",
            "png": "image/png",
            "jpg": "image/jpeg",
            "jpeg": "image/jpeg",
            "pdf": "application/pdf",
        }.get(ext, "text/plain")

        if ext == "ipynb":
            import json as _json

            parts = uri.replace("gs://", "").split("/", 1)
            raw = storage.Client().bucket(parts[0]).blob(parts[1]).download_as_text()
            cells = _json.loads(raw).get("cells", [])
            code = "\n".join("".join(c["source"]) for c in cells if c.get("cell_type") == "code" and c["source"])
            file_parts.append(types.Part.from_text(text=f"# Notebook code:\n{code}"))
        else:
            file_parts.append(types.Part.from_uri(file_uri=uri, mime_type=mime))

    row = next(
        iter(
            bq.query(
                f"SELECT title, rubric, max_score FROM `{ASSIGNMENTS}` WHERE assignment_id = '{sub['assignment_id']}'"
            ).result()
        ),
        None,
    )
    if not row:
        raise ValueError(f"Assignment {sub['assignment_id']} not found")

    prompt = build_prompt("", row.rubric, row.title)
    start = time.time()
    resp = ai.models.generate_content(
        model=MODEL,
        contents=[types.Part.from_text(text=prompt), *file_parts],
        config=types.GenerateContentConfig(system_instruction=SYSTEM_PROMPT),
    )
    elapsed = int((time.time() - start) * 1000)

    if resp.usage_metadata:
        log.info(
            "  tokens: %d prompt + %d output = %d total",
            resp.usage_metadata.prompt_token_count,
            resp.usage_metadata.candidates_token_count,
            resp.usage_metadata.total_token_count,
        )

    if not resp.text or not resp.candidates:
        reason = str(resp.candidates[0].finish_reason) if resp.candidates else "no_candidates"
        raise RuntimeError(f"Empty response (finish_reason: {reason})")

    grade = Grade(**json.loads(resp.text.strip().removeprefix("```json").removesuffix("```").strip()))

    rubric_json = json.dumps({k: v.model_dump() for k, v in grade.rubric_breakdown.items()})

    score = grade.score if grade.score is not None else 0

    return {
        "result_id": str(uuid.uuid4()),
        "submission_id": sub["submission_id"],
        "score": score,
        "max_score": row.max_score,
        "feedback": grade.feedback,
        "rubric_breakdown": rubric_json,
        "model_used": MODEL,
        "processing_time_ms": elapsed,
        "graded_at": datetime.now(timezone.utc).isoformat(),
        "sub_submitted_at": sub["submitted_at"].isoformat()
        if isinstance(sub.get("submitted_at"), datetime)
        else sub.get("submitted_at"),
    }


def run(bq, ai, log):
    rows = bq.query(
        f"SELECT * FROM `{SUBMISSIONS}` s WHERE NOT EXISTS (SELECT 1 FROM `{RESULTS}` g WHERE g.submission_id = s.submission_id AND g.sub_submitted_at = s.submitted_at)"
    ).result()

    count = 0
    for row in rows:
        sub = dict(row)
        try:
            log.info("Grading %s …", sub["submission_id"])
            result = grade_one(bq, ai, sub, log)

            errors = bq.insert_rows_json(RESULTS, [result])
            if errors:
                raise RuntimeError(f"Insert error: {errors}")

            count += 1
            log.info("  → score %s / %s", result["score"], result["max_score"])
            log.info("  → feedback: %s", result["feedback"])
        except Exception as e:
            log.error("Failed %s: %s", sub["submission_id"], e)

    log.info("Graded %d submissions", count)
    return count


if __name__ == "__main__":
    bq = bigquery.Client(project=PROJECT, location=LOCATION)
    ai = genai.Client(vertexai=True, project=PROJECT, location=LOCATION)

    logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(message)s")
    log = logging.getLogger("grade")
    log.setLevel(logging.INFO)

    run(bq, ai, log)
