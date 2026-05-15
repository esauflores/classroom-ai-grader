import json
import logging
import os
from typing import cast

import requests

os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"

from dotenv import find_dotenv, load_dotenv
from google.cloud import bigquery, secretmanager
from google.cloud.secretmanager_v1.types import Secret, SecretPayload
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow

load_dotenv(find_dotenv())

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

PROJECT = os.environ.get("GCP_PROJECT_ID")
DATASET = os.environ.get("GCP_DATASET_ID", "classroom_grader")
LOCATION = os.environ.get("GCP_LOCATION", "US")

SCOPES = sorted(
    [
        "https://www.googleapis.com/auth/classroom.courses.readonly",
        "https://www.googleapis.com/auth/classroom.student-submissions.students.readonly",
        "https://www.googleapis.com/auth/classroom.rosters.readonly",
        "https://www.googleapis.com/auth/drive.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
    ]
)


def oauth_key(user: str) -> str:
    s = user.replace("@", "_at_").replace(".", "_dot_")
    return f"classroom-grader-oauth-token-{s}"


sm = secretmanager.SecretManagerServiceClient()


def save_secret(name: str, data: dict):
    parent = f"projects/{PROJECT}"
    try:
        sm.create_secret(parent=parent, secret_id=name, secret=Secret(replication={"automatic": {}}))
    except Exception:
        pass
    sm.add_secret_version(parent=f"{parent}/secrets/{name}", payload=SecretPayload(data=json.dumps(data).encode()))
    print(f"  token saved to Secret Manager")


def get_email(creds: Credentials) -> str:
    resp = requests.get(
        "https://www.googleapis.com/oauth2/v1/userinfo?alt=json",
        headers={"Authorization": f"Bearer {creds.token}"},
    )
    resp.raise_for_status()
    return resp.json()["email"]


def main():
    config = sm.access_secret_version(
        name=f"projects/{PROJECT}/secrets/classroom-grader-oauth-client/versions/latest"
    ).payload.data.decode()

    if not config:
        print("OAuth client config not found in Secret Manager")
        return

    flow = InstalledAppFlow.from_client_config(json.loads(config), SCOPES)
    creds = cast(Credentials, flow.run_local_server(port=0))

    email = get_email(creds)
    print(f"Authenticated as: {email}")
    save_secret(oauth_key(email), json.loads(creds.to_json()))

    bq = bigquery.Client(project=PROJECT, location=LOCATION)
    bq.query(f"DELETE FROM `{PROJECT}.{DATASET}.teachers` WHERE teacher_id = '{email}'").result()
    bq.load_table_from_json(
        [{"teacher_id": email, "name": email, "token_key": oauth_key(email)}],
        f"{PROJECT}.{DATASET}.teachers",
    ).result()
    print(f"  teacher registered/updated in BigQuery")

    print(f"\nDone. Teacher {email} is now registered.")
    print(f"Run 'just run' to extract data for all teachers.")


if __name__ == "__main__":
    main()
