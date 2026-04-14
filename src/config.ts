import type { ReportConfig } from "./types";
import * as readline from "node:readline";
import { resolve } from "node:path";

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg.startsWith("--") && i + 1 < argv.length) {
      const key = arg.slice(2);
      const value = argv[i + 1]!;
      if (!value.startsWith("--")) {
        args[key] = value;
        i++;
      }
    }
  }
  return args;
}

function isValidDate(dateStr: string): boolean {
  if (!/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) return false;
  const [mm, dd, yyyy] = dateStr.split("-");
  return !isNaN(Date.parse(`${yyyy}-${mm}-${dd}`));
}

/** Convert MM-DD-YYYY to YYYY-MM-DD for internal use (Date parsing). */
export function toISO(dateStr: string): string {
  const [mm, dd, yyyy] = dateStr.split("-");
  return `${yyyy}-${mm}-${dd}`;
}

async function promptUser(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function promptForDate(label: string): Promise<string> {
  while (true) {
    const input = await promptUser(`Enter ${label} (MM-DD-YYYY): `);
    if (isValidDate(input)) {
      return input;
    }
    console.error(`Invalid date format: "${input}". Please use MM-DD-YYYY.`);
  }
}

export async function loadConfig(): Promise<ReportConfig> {
  const args = parseArgs(process.argv.slice(2));

  const username = process.env["RCA_USERNAME"];
  const password = process.env["RCA_PASSWORD"];
  const baseUrl = process.env["RCA_BASE_URL"] ?? "https://app.rcahousepoints.com";

  if (!username || !password) {
    console.error("Error: RCA_USERNAME and RCA_PASSWORD must be set in .env");
    process.exit(1);
  }

  let startDate = args["start"] ?? "";
  let endDate = args["end"] ?? "";

  if (!startDate || !isValidDate(startDate)) {
    if (startDate && !isValidDate(startDate)) {
      console.error(`Invalid start date: "${startDate}"`);
    }
    startDate = await promptForDate("start date");
  }

  if (!endDate || !isValidDate(endDate)) {
    if (endDate && !isValidDate(endDate)) {
      console.error(`Invalid end date: "${endDate}"`);
    }
    endDate = await promptForDate("end date");
  }

  if (new Date(toISO(startDate)) > new Date(toISO(endDate))) {
    console.error("Error: Start date must be before end date.");
    process.exit(1);
  }

  const grade = args["grade"] ?? "all";
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const rawOutput = args["output"] ?? `output/report-${timestamp}.xlsx`;

  // Validate output path stays within the project directory
  const projectRoot = resolve(".");
  const outputPath = resolve(rawOutput);
  if (!outputPath.startsWith(projectRoot)) {
    console.error(`Error: Output path must be within the project directory. Got: ${rawOutput}`);
    process.exit(1);
  }

  const headed = "headed" in args || process.argv.includes("--headed");

  return {
    startDate,
    endDate,
    grade,
    outputPath,
    headed,
    username,
    password,
    baseUrl,
  };
}
