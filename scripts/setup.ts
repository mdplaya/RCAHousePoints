/**
 * Setup Script
 *
 * Handles first-time setup on a new machine:
 * 1. Installs dependencies (bun install)
 * 2. Installs Chromium for Playwright
 * 3. Creates .env from .env.example if missing
 * 4. Validates the environment
 *
 * Usage: bun run scripts/setup.ts
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dir, "..");

async function run(cmd: string[]): Promise<{ success: boolean; output: string }> {
  const proc = Bun.spawn(cmd, {
    cwd: projectRoot,
    stdout: "pipe",
    stderr: "pipe",
  });

  const stdout = await new Response(proc.stdout).text();
  const stderr = await new Response(proc.stderr).text();
  const exitCode = await proc.exited;

  return {
    success: exitCode === 0,
    output: stdout + stderr,
  };
}

async function setup(): Promise<void> {
  console.log("=== RCA House Points - Setup ===\n");

  // Step 1: Check Bun
  console.log("[1/4] Checking Bun installation...");
  const bunVersion = await run(["bun", "--version"]);
  if (!bunVersion.success) {
    console.error("  Bun is not installed. Install it from https://bun.sh");
    process.exit(1);
  }
  console.log(`  Bun ${bunVersion.output.trim()} found.\n`);

  // Step 2: Install dependencies
  console.log("[2/4] Installing dependencies...");
  const install = await run(["bun", "install"]);
  if (!install.success) {
    console.error("  Failed to install dependencies:", install.output);
    process.exit(1);
  }
  console.log("  Dependencies installed.\n");

  // Step 3: Install Chromium
  console.log("[3/4] Installing Chromium for Playwright...");
  const chromium = await run(["bunx", "playwright", "install", "chromium"]);
  if (!chromium.success) {
    console.error("  Failed to install Chromium:", chromium.output);
    process.exit(1);
  }
  console.log("  Chromium installed.\n");

  // Step 4: Check .env
  console.log("[4/4] Checking environment configuration...");
  const envPath = resolve(projectRoot, ".env");
  const envExamplePath = resolve(projectRoot, ".env.example");

  if (!existsSync(envPath)) {
    if (existsSync(envExamplePath)) {
      const content = await Bun.file(envExamplePath).text();
      await Bun.write(envPath, content);
      console.log("  Created .env from .env.example.");
      console.log("  >>> IMPORTANT: Edit .env with your RCA credentials before running reports. <<<\n");
    } else {
      const defaultEnv = "RCA_USERNAME=your_username\nRCA_PASSWORD=your_password\nRCA_BASE_URL=https://app.rcahousepoints.com\n";
      await Bun.write(envPath, defaultEnv);
      console.log("  Created .env with placeholder values.");
      console.log("  >>> IMPORTANT: Edit .env with your RCA credentials before running reports. <<<\n");
    }
  } else {
    // Validate that env has required values
    const envContent = await Bun.file(envPath).text();
    const hasUsername = envContent.includes("RCA_USERNAME=") && !envContent.includes("RCA_USERNAME=your_username");
    const hasPassword = envContent.includes("RCA_PASSWORD=") && !envContent.includes("RCA_PASSWORD=your_password");

    if (!hasUsername || !hasPassword) {
      console.log("  .env exists but appears to have placeholder credentials.");
      console.log("  >>> IMPORTANT: Edit .env with your actual RCA credentials. <<<\n");
    } else {
      console.log("  .env configured.\n");
    }
  }

  // Summary
  console.log("=== Setup Complete ===\n");
  console.log("Usage:");
  console.log("  bun run src/index.ts --start 08-01-2025 --end 04-13-2026 --grade all");
  console.log("");
  console.log("Or use the Claude Code skill:");
  console.log("  /generate-report 08-01-2025 04-13-2026 all");
  console.log("");
}

setup();
