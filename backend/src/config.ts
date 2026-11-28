import dotenv from "dotenv";
import { z } from "zod";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../.env") });
const schema = z.object({ NODE_ENV:z.string().default("development"), APP_PORT:z.coerce.number().default(3001), FRONTEND_URL:z.string().default("http://localhost:3000"), DATABASE_URL:z.string().min(1), JWT_ACCESS_SECRET:z.string().min(32), JWT_REFRESH_SECRET:z.string().min(32), ACCESS_TOKEN_TTL:z.string().default("15m"), REFRESH_TOKEN_DAYS:z.coerce.number().int().positive().default(7), ANALYTICS_URL:z.string().url().default("http://localhost:8000"), ANALYTICS_SERVICE_TOKEN:z.string().min(1).default("local-analytics-token-change-me") });
export const env = schema.parse(process.env);
