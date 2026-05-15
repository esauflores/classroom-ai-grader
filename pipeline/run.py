import os

os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"

import logging

from dotenv import find_dotenv, load_dotenv
from google import genai
from google.cloud import bigquery, secretmanager

from extract.run import run as extract
from grade.run import run as grade

load_dotenv(find_dotenv())

PROJECT = os.environ.get("GCP_PROJECT_ID")
DATASET = os.environ.get("GCP_DATASET_ID", "classroom_grader")
LOCATION = os.environ.get("GCP_LOCATION", "US")
MODEL = os.environ.get("AI_MODEL", "gemini-2.5-flash")


def run():
    bq = bigquery.Client(project=PROJECT, location=LOCATION)
    sm = secretmanager.SecretManagerServiceClient()
    ai = genai.Client(vertexai=True, project=PROJECT, location=LOCATION)

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log = logging.getLogger("pipeline")
    log.setLevel(logging.INFO)
    log.info("Pipeline started")

    log.info("--- Extract ---")
    extract(bq, sm, log)

    log.info("--- Grade ---")
    grade(bq, ai, log)

    log.info("Pipeline complete")


if __name__ == "__main__":
    run()
