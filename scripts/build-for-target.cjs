#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT_DIR = path.resolve(__dirname, "..");

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }

  const content = fs.readFileSync(filePath, "utf8");
  const result = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const cleanLine = line.startsWith("export ") ? line.slice(7) : line;
    const separatorIndex = cleanLine.indexOf("=");
    if (separatorIndex < 0) {
      continue;
    }

    const key = cleanLine.slice(0, separatorIndex).trim();
    let value = cleanLine.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    value = value.replace(/\\n/g, "\n");
    result[key] = value;
  }

  return result;
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyPath(sourcePath, destinationPath) {
  if (!fs.existsSync(sourcePath)) {
    return false;
  }

  ensureDir(path.dirname(destinationPath));
  fs.cpSync(sourcePath, destinationPath, { recursive: true });
  return true;
}

function writeEnvFile(filePath, envMap) {
  const lines = Object.entries(envMap).map(([key, value]) => `${key}=${String(value ?? "")}`);
  fs.writeFileSync(filePath, `${lines.join("\n")}\n`, "utf8");
}

function runNextBuild(env) {
  return new Promise((resolve, reject) => {
    const nextBinPath = path.join(ROOT_DIR, "node_modules", "next", "dist", "bin", "next");
    const child = spawn(process.execPath, [nextBinPath, "build"], {
      cwd: ROOT_DIR,
      stdio: "inherit",
      env,
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`next build failed with exit code ${code}`));
    });
  });
}

function createBundle(target, mergedBuildEnv) {
  const distRoot = path.join(ROOT_DIR, "dist");
  const bundleDir = path.join(distRoot, `deploy-${target}`);

  if (fs.existsSync(bundleDir)) {
    fs.rmSync(bundleDir, { recursive: true, force: true });
  }
  ensureDir(bundleDir);

  const requiredPaths = [
    ".next",
    "public",
    "package.json",
    "package-lock.json",
    "next.config.mjs",
    "middleware.js",
  ];

  for (const relativePath of requiredPaths) {
    const from = path.join(ROOT_DIR, relativePath);
    const to = path.join(bundleDir, relativePath);
    copyPath(from, to);
  }

  const serverEnvFile = path.join(ROOT_DIR, `.env.server.${target}`);
  if (fs.existsSync(serverEnvFile)) {
    const serverEnv = parseEnvFile(serverEnvFile);
    writeEnvFile(path.join(bundleDir, ".env.production"), serverEnv);
    console.log(`Included runtime env: .env.server.${target} -> ${path.join("dist", `deploy-${target}`, ".env.production")}`);
  } else {
    // Fallback keeps target URL values aligned when runtime env file is not created yet.
    writeEnvFile(path.join(bundleDir, ".env.production"), {
      SITE_URL: mergedBuildEnv.SITE_URL || "",
      NEXT_PUBLIC_SITE_URL: mergedBuildEnv.NEXT_PUBLIC_SITE_URL || "",
    });
    console.log("No .env.server target file found. Wrote minimal .env.production with SITE_URL + NEXT_PUBLIC_SITE_URL.");
  }

  const readmePath = path.join(bundleDir, "DEPLOY_README.txt");
  fs.writeFileSync(
    readmePath,
    [
      `Deploy bundle target: ${target}`,
      "",
      "Suggested server steps:",
      "1. Upload this folder contents to your server project directory.",
      "2. Run: npm ci --omit=dev",
      "3. Run: npm run start",
      "",
      "This bundle contains prebuilt .next artifacts from local machine.",
    ].join("\n"),
    "utf8",
  );

  console.log(`Bundle ready: ${bundleDir}`);
}

async function main() {
  const args = process.argv.slice(2);
  const target = args[0] || "devserver";
  const withBundle = args.includes("--bundle");

  const baseEnvFile = path.join(ROOT_DIR, ".env.local");
  const targetBuildEnvFile = path.join(ROOT_DIR, `.env.build.${target}`);

  const baseEnv = parseEnvFile(baseEnvFile);
  if (!fs.existsSync(targetBuildEnvFile)) {
    console.error(`Missing target env override: ${targetBuildEnvFile}`);
    console.error(`Create it from .env.build.${target}.example and set target values.`);
    process.exit(1);
  }
  const targetEnv = parseEnvFile(targetBuildEnvFile);

  const mergedBuildEnv = {
    ...baseEnv,
    ...targetEnv,
    NODE_ENV: "production",
  };

  if (!mergedBuildEnv.SITE_URL && !mergedBuildEnv.NEXT_PUBLIC_SITE_URL) {
    console.error("Either SITE_URL or NEXT_PUBLIC_SITE_URL must be set in target env.");
    process.exit(1);
  }
  if (!mergedBuildEnv.SITE_URL && mergedBuildEnv.NEXT_PUBLIC_SITE_URL) {
    mergedBuildEnv.SITE_URL = mergedBuildEnv.NEXT_PUBLIC_SITE_URL;
  }
  if (!mergedBuildEnv.NEXT_PUBLIC_SITE_URL && mergedBuildEnv.SITE_URL) {
    mergedBuildEnv.NEXT_PUBLIC_SITE_URL = mergedBuildEnv.SITE_URL;
  }

  const finalEnv = {
    ...process.env,
    ...mergedBuildEnv,
  };

  console.log(`Building target: ${target}`);
  console.log(`SITE_URL=${finalEnv.SITE_URL}`);
  console.log(`NEXT_PUBLIC_SITE_URL=${finalEnv.NEXT_PUBLIC_SITE_URL}`);

  await runNextBuild(finalEnv);
  console.log("Build completed successfully.");

  if (withBundle) {
    createBundle(target, mergedBuildEnv);
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
