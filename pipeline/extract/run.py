import os

os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"
import io
import json
import logging
import re

from google.auth.transport.requests import Request
from google.cloud import bigquery, secretmanager, storage
from google.cloud.secretmanager_v1.types import Secret, SecretPayload
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload

PROJECT = os.environ.get("GCP_PROJECT_ID")
DATASET = os.environ.get("GCP_DATASET_ID", "classroom_grader")
LOCATION = os.environ.get("GCP_LOCATION", "US")
BUCKET = os.environ.get("GCP_BUCKET_NAME")

SCOPES = sorted(
    [
        "https://www.googleapis.com/auth/classroom.courses.readonly",
        "https://www.googleapis.com/auth/classroom.student-submissions.students.readonly",
        "https://www.googleapis.com/auth/classroom.rosters.readonly",
        "https://www.googleapis.com/auth/drive.readonly",
    ]
)


def oauth_key(user: str) -> str:
    return f"classroom-grader-oauth-token-{user.replace('@', '_at_').replace('.', '_dot_')}"


def load_secret(sm: secretmanager.SecretManagerServiceClient, name: str) -> dict | None:
    try:
        resp = sm.access_secret_version(name=f"projects/{PROJECT}/secrets/{name}/versions/latest")
        return json.loads(resp.payload.data.decode())
    except Exception:
        return None


def save_secret(sm: secretmanager.SecretManagerServiceClient, name: str, data: dict):
    parent = f"projects/{PROJECT}"
    try:
        sm.create_secret(parent=parent, secret_id=name, secret=Secret(replication={"automatic": {}}))
    except Exception:
        pass
    sm.add_secret_version(parent=f"{parent}/secrets/{name}", payload=SecretPayload(data=json.dumps(data).encode()))


def get_credentials(sm: secretmanager.SecretManagerServiceClient, log, user: str):
    token = load_secret(sm, oauth_key(user))
    if token:
        creds = Credentials.from_authorized_user_info(token, SCOPES)
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
            save_secret(sm, oauth_key(user), json.loads(creds.to_json()))
        if creds and creds.valid:
            return creds
    config = load_secret(sm, "classroom-grader-oauth-client")
    if not config:
        raise FileNotFoundError(
            "Upload credentials.json to Secret Manager:\n"
            f"  gcloud secrets create classroom-grader-oauth-client --project={PROJECT}\n"
            f"  gcloud secrets versions add classroom-grader-oauth-client --data-file=credentials.json --project={PROJECT}"
        )
    flow = InstalledAppFlow.from_client_config(config, SCOPES)
    creds = flow.run_local_server(port=0)
    save_secret(sm, oauth_key(user), json.loads(creds.to_json()))
    return creds


def paginate(method, **kwargs):
    items, page = [], None
    while True:
        p = {**kwargs}
        if page:
            p["pageToken"] = page
        resp = method(**p).execute()
        keys = [k for k in resp if k != "nextPageToken"]
        if not keys:
            break
        items.extend(resp[keys[0]])
        page = resp.get("nextPageToken")
        if not page:
            break
    return items


def bq_insert(bq, table, rows, log):
    if rows:
        bq.load_table_from_json(rows, f"{PROJECT}.{DATASET}.{table}").result()
        log.info("  loaded %d into %s", len(rows), table)


def drive_file_id(url: str) -> str | None:
    m = re.search(r"(?:/file/d/|/document/d/|/spreadsheets/d/|/presentation/d/|/drive/)([a-zA-Z0-9_-]+)", url)
    return m.group(1) if m else None


def download_attachment(drive, url: str, sub_id: str, index: int, log) -> str | None:
    fid = drive_file_id(url)
    if not fid:
        log.warning("  could not extract file ID from %s", url)
        return None
    try:
        meta = drive.files().get(fileId=fid, fields="name,mimeType").execute()
        name = meta.get("name", f"{sub_id}_{index}")
        mime = meta.get("mimeType", "")
        if mime.startswith("application/vnd.google-apps."):
            ext = {"document": ".docx", "spreadsheet": ".xlsx", "presentation": ".pptx"}.get(
                mime.split(".")[-1], ".pdf"
            )
            name = f"{sub_id}_{index}{ext}"
        buf = io.BytesIO()
        if mime.startswith("application/vnd.google-apps."):
            export_map = {
                "application/vnd.google-apps.document": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "application/vnd.google-apps.spreadsheet": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "application/vnd.google-apps.presentation": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            }
            request = drive.files().export(fileId=fid, mimeType=export_map.get(mime, "application/pdf"))
        else:
            request = drive.files().get_media(fileId=fid)
        downloader = MediaIoBaseDownload(buf, request)
        done = False
        while not done:
            _, done = downloader.next_chunk()
        buf.seek(0)
        bucket = storage.Client().bucket(BUCKET)
        bucket.blob(f"submissions/{sub_id}/{name}").upload_from_file(buf, content_type=mime)
        uri = f"gs://{BUCKET}/submissions/{sub_id}/{name}"
        log.info("  staged: %s", uri)
        return uri
    except Exception as e:
        log.warning("  failed to process %s: %s", url, e)
        return None


def extract_teacher(sm, bq, log, user: str):
    creds = get_credentials(sm, log, user)
    api = build("classroom", "v1", credentials=creds, cache_discovery=False)
    drive = build("drive", "v3", credentials=creds, cache_discovery=False)

    courses = paginate(api.courses().list, pageSize=100, teacherId="me")
    existing = bq.query(f"SELECT teacher_id FROM `{PROJECT}.{DATASET}.teachers` WHERE teacher_id = '{user}'").result()
    if existing.total_rows == 0:
        bq_insert(bq, "teachers", [{"teacher_id": user, "name": user, "token_key": oauth_key(user)}], log)
    bq_insert(bq, "courses", [{"course_id": c["id"], "name": c.get("name"), "teacher_id": user} for c in courses], log)
    log.info("  %d courses", len(courses))

    for c in courses:
        students = paginate(api.courses().students().list, courseId=c["id"], pageSize=100)
        existing_s = {r.student_id for r in bq.query(f"SELECT student_id FROM `{PROJECT}.{DATASET}.students`").result()}
        new_s = []
        for s in students:
            if s["userId"] in existing_s:
                continue
            profile = s.get("profile", {})
            new_s.append(
                {
                    "student_id": s["userId"],
                    "name": profile.get("name", {}).get("fullName", s["userId"]),
                    "created_at": __import__("datetime").datetime.utcnow().isoformat(),
                }
            )
        bq_insert(bq, "students", new_s, log)
        log.info("  %s: %d students", c.get("name", c["id"]), len(students))

    assignments = []
    for c in courses:
        cw = [
            a
            for a in paginate(api.courses().courseWork().list, courseId=c["id"], pageSize=100)
            if a.get("workType") == "ASSIGNMENT" and a.get("state") == "PUBLISHED"
        ]
        assignments.extend(cw)
        log.info("  %s: %d assignments", c.get("name", c["id"]), len(cw))

    existing_a = {r.assignment_id for r in bq.query(f"SELECT assignment_id FROM `{PROJECT}.{DATASET}.assignments`")}
    new_a = []
    for a in assignments:
        if a["id"] in existing_a:
            continue
        dd = a.get("dueDate")
        due = (
            f"{dd['year']:04d}-{dd['month']:02d}-{dd['day']:02d}T{a.get('dueTime', {}).get('hours', 23):02d}:{a.get('dueTime', {}).get('minutes', 59):02d}:00"
            if dd
            else None
        )
        new_a.append(
            {
                "assignment_id": a["id"],
                "course_id": a.get("courseId"),
                "title": a.get("title"),
                "description": a.get("description"),
                "max_score": a.get("maxPoints", 0),
                "due_date": due,
                "rubric": "{}",
            }
        )
    bq_insert(bq, "assignments", new_a, log)

    existing_subs = {
        (
            r.assignment_id,
            r.student_id,
            str(r.submitted_at).split(".")[0].replace("+00:00", "").replace("UTC", "").strip(),
        )
        for r in bq.query(
            f"SELECT assignment_id, student_id, submitted_at FROM `{PROJECT}.{DATASET}.submissions`"
        ).result()
    }
    new_subs = []
    for c in courses:
        for a in assignments:
            if a.get("courseId") != c["id"]:
                continue
            for s in paginate(
                api.courses().courseWork().studentSubmissions().list,
                courseId=c["id"],
                courseWorkId=a["id"],
                pageSize=100,
            ):
                key = (
                    s.get("courseWorkId"),
                    s.get("userId"),
                    (s.get("updateTime") or "").replace("Z", "").replace("T", " ").split(".")[0].strip(),
                )
                if key not in existing_subs:
                    uris = []
                    for i, att in enumerate(s.get("assignmentSubmission", {}).get("attachments", [])):
                        url = None
                        if "driveFile" in att:
                            url = att["driveFile"].get("alternateLink")
                        elif "link" in att:
                            url = att["link"].get("url")
                        elif "youtubeVideo" in att:
                            url = att["youtubeVideo"].get("alternateLink")
                        if url:
                            gcs = download_attachment(drive, url, s["id"], i, log)
                            if gcs:
                                uris.append(gcs)
                    new_subs.append(
                        {
                            "submission_id": s["id"],
                            "student_id": s.get("userId"),
                            "assignment_id": s.get("courseWorkId"),
                            "source_uris": uris,
                            "submitted_at": (s.get("updateTime") or "")
                            .replace("Z", "")
                            .replace("T", " ")
                            .split(".")[0],
                        }
                    )
    bq_insert(bq, "submissions", new_subs, log)
    log.info("  total submissions: %d", len(new_subs))


def run(bq, sm, log):
    teachers = bq.query(f"SELECT teacher_id FROM `{PROJECT}.{DATASET}.teachers`").result()
    ids = [r.teacher_id for r in teachers]
    if not ids:
        log.warning("No teachers found in database")
        return
    log.info("Extracting for %d teachers", len(ids))
    for tid in ids:
        log.info("--- Teacher: %s ---", tid)
        try:
            extract_teacher(sm, bq, log, tid)
        except Exception as e:
            log.error("Failed for %s: %s", tid, e)


if __name__ == "__main__":
    bq = bigquery.Client(project=PROJECT, location=LOCATION)
    sm = secretmanager.SecretManagerServiceClient()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log = logging.getLogger("extract")
    log.setLevel(logging.INFO)

    run(bq, sm, log)
