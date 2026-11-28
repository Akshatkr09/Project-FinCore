import type { NextConfig } from "next";
import dotenv from "dotenv";
import path from "node:path";
// Load the monorepo root .env so NEXT_PUBLIC_API_URL is available in dev/build.
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });
const config: NextConfig = {};
export default config;
