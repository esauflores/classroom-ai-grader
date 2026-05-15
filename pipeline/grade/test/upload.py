import json
import os
from datetime import datetime, timezone
from pathlib import Path

from dotenv import find_dotenv, load_dotenv
from google.cloud import bigquery, storage

load_dotenv(find_dotenv())

BUCKET = os.environ.get("GCP_BUCKET_NAME")
PROJECT = os.environ.get("GCP_PROJECT_ID")
DATASET = os.environ.get("GCP_DATASET_ID", "classroom_grader")
LOCATION = os.environ.get("GCP_LOCATION", "US")

TEST_DIR = Path(__file__).parent

SUBMISSIONS = f"{PROJECT}.{DATASET}.submissions"
ASSIGNMENTS = f"{PROJECT}.{DATASET}.assignments"


def upload_gcs(folder: Path):
    name = folder.name
    bucket = storage.Client().bucket(BUCKET)
    for f in folder.iterdir():
        if not f.is_file() or f.name == "meta.json":
            continue
        bucket.blob(f"submissions/{name}/{f.name}").upload_from_filename(str(f))
        print(f"  uploaded {f.name}")


def load_bq(items: list[dict]):
    client = bigquery.Client(project=PROJECT, location=LOCATION)

    asn_map = {}
    for i, item in enumerate(items):
        title = item["assignment_title"]
        if title not in asn_map:
            asn_id = f"ASN-{len(asn_map) + 1:03d}"
            asn_map[title] = asn_id
            row = {
                "assignment_id": asn_id,
                "title": title,
                "description": item["assignment_description"],
                "max_score": item["max_score"],
                "rubric": json.dumps(item.get("rubric") or item.get("criteria")),
                "due_date": item["due_date"],
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            existing = client.query(
                f"SELECT assignment_id FROM `{ASSIGNMENTS}` WHERE assignment_id = '{asn_id}'"
            ).result()
            if existing.total_rows == 0:
                client.insert_rows_json(ASSIGNMENTS, [row])
                print(f"  + assignment {asn_id}: {title}")

    existing = {r.submission_id for r in client.query(f"SELECT submission_id FROM `{SUBMISSIONS}`")}
    new = []
    for i, item in enumerate(items):
        sid = item["_folder"]
        if sid in existing:
            print(f"  ~ {sid} already exists, skipping")
            continue
        new.append(
            {
                "submission_id": sid,
                "student_id": f"STU-{i + 1:03d}",
                "assignment_id": asn_map[item["assignment_title"]],
                "submitted_at": item["submitted_at"],
            "source_uris": [f"gs://{BUCKET}/submissions/{sid}/{f}" for f in item["_files"]],
            }
        )

    if new:
        client.load_table_from_json(new, SUBMISSIONS).result()
        print(f"  + {len(new)} submissions loaded")


if __name__ == "__main__":
    items = []
    for folder in sorted(TEST_DIR.iterdir()):
        meta = folder / "meta.json"
        if not folder.is_dir() or not meta.exists():
            continue
        print(f"\n{folder.name}:")
        upload_gcs(folder)

        data = json.loads(meta.read_text())
        data["_folder"] = folder.name
        data["_files"] = [f.name for f in folder.iterdir() if f.is_file() and f.name != "meta.json"]
        items.append(data)

    print("\nLoading into BigQuery …")
    load_bq(items)
    print("\nDone.")
