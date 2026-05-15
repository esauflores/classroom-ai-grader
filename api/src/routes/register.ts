import { Hono } from "hono";
import { auth, OAuth2Client } from "google-auth-library";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { BigQuery } from "@google-cloud/bigquery";

const PROJECT = process.env.GCP_PROJECT_ID!;
const DATASET = process.env.GCP_DATASET_ID || "classroom_grader";
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID!;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET!;
const REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || "http://localhost:5173";

const SCOPES = [
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.student-submissions.students.readonly",
  "https://www.googleapis.com/auth/classroom.rosters.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
];

function oauthKey(email: string) {
  return `classroom-grader-oauth-token-${email.replace("@", "_at_").replace(/\./g, "_dot_")}`;
}

export const register = new Hono().post("/", async (c) => {
  const { code } = await c.req.json<{ code: string }>();
  if (!code) return c.json({ error: "Missing authorization code" }, 400);

  try {
    const oauth = new OAuth2Client(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);
    const { tokens } = await oauth.getToken(code);
    if (!tokens.refresh_token) return c.json({ error: "No refresh token returned" }, 400);

    const login = await oauth.getTokenInfo(tokens.access_token!);
    const email = login.email!;
    const secretId = oauthKey(email);

    // Store refresh token in Secret Manager (only if we got a new one)
    if (tokens.refresh_token) {
      const tokenPayload = {
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        refresh_token: tokens.refresh_token,
        token_uri: "https://oauth2.googleapis.com/token",
        scopes: SCOPES,
      };
      const sm = new SecretManagerServiceClient();
      const parent = `projects/${PROJECT}`;
      try {
        await sm.createSecret({ parent, secretId, secret: { replication: { automatic: {} } } });
      } catch { /* exists */ }
      await sm.addSecretVersion({
        parent: `${parent}/secrets/${secretId}`,
        payload: { data: Buffer.from(JSON.stringify(tokenPayload)) },
      });
    }

    // Register teacher in BigQuery (only if not already registered)
    const bq = new BigQuery({ projectId: PROJECT });
    const [existing] = await bq.query(
      `SELECT teacher_id FROM \`${PROJECT}.${DATASET}.teachers\` WHERE teacher_id = '${email}'`,
    );
    if (!existing.length) {
      await bq.dataset(DATASET).table("teachers").insert({ teacher_id: email, name: email, token_key: secretId });
    }

    return c.json({ email, token: secretId });
  } catch (e: any) {
    console.error("Registration failed:", e);
    return c.json({ error: e.message }, 500);
  }
});
