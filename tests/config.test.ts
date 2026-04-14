import { test, expect } from "bun:test";
import { toISO } from "../src/config";

// Test the date validation logic directly since loadConfig depends on stdin/env
function isValidDate(dateStr: string): boolean {
  if (!/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) return false;
  const [mm, dd, yyyy] = dateStr.split("-");
  return !isNaN(Date.parse(`${yyyy}-${mm}-${dd}`));
}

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

test("isValidDate accepts MM-DD-YYYY format", () => {
  expect(isValidDate("09-01-2025")).toBe(true);
  expect(isValidDate("04-13-2026")).toBe(true);
  expect(isValidDate("12-31-2025")).toBe(true);
});

test("isValidDate rejects invalid formats", () => {
  expect(isValidDate("09/01/2025")).toBe(false);
  expect(isValidDate("2025-09-01")).toBe(false);
  expect(isValidDate("9-1-2025")).toBe(false);
  expect(isValidDate("not-a-date")).toBe(false);
  expect(isValidDate("")).toBe(false);
  expect(isValidDate("13-01-2025")).toBe(false);
});

test("toISO converts MM-DD-YYYY to YYYY-MM-DD", () => {
  expect(toISO("09-01-2025")).toBe("2025-09-01");
  expect(toISO("04-13-2026")).toBe("2026-04-13");
  expect(toISO("01-01-2025")).toBe("2025-01-01");
});

test("parseArgs extracts key-value pairs", () => {
  const result = parseArgs(["--start", "09-01-2025", "--end", "04-13-2026", "--grade", "all"]);
  expect(result).toEqual({
    start: "09-01-2025",
    end: "04-13-2026",
    grade: "all",
  });
});

test("parseArgs handles missing values", () => {
  const result = parseArgs(["--start", "--end", "04-13-2026"]);
  expect(result).toEqual({ end: "04-13-2026" });
});

test("parseArgs handles empty input", () => {
  const result = parseArgs([]);
  expect(result).toEqual({});
});

test("parseArgs handles output path", () => {
  const result = parseArgs(["--output", "output/custom-report.xlsx"]);
  expect(result).toEqual({ output: "output/custom-report.xlsx" });
});
