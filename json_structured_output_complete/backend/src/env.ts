import dotenv from "dotenv";
import path from "path";

let loaded = false;

export function loadEnv(): void {
  if (loaded) return;
  // Load root .env first (shared API keys), then local .env (overrides)
  dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
  dotenv.config();
  loaded = true;
}
