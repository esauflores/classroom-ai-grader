import "dotenv/config";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";
import { register } from "./routes/register";
import { stats } from "./routes/stats";

const app = new Hono();

app.use("/*", cors({ origin: "http://localhost:5173" }));

app.route("/api/register", register);
app.route("/api/stats", stats);

serve({ fetch: app.fetch, port: 8080 }, (info) => {
  console.log(`API server running on http://localhost:${info.port}`);
});
