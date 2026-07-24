import { spawnSync } from "node:child_process";

const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const script = isVercel ? "build:vercel" : "build:sites";

const result = spawnSync("npm", ["run", script], {
  stdio: "inherit",
  shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
