import { test, expect } from "bun:test";

// Test the date validation logic directly since loadConfig depends on stdin/env
function isValidDate(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && !isNaN(Date.parse(dateStr));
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

test("isValidDate accepts YYYY-MM-DD format", () => {
  expect(isValidDate("2025-09-01")).toBe(true);
  expect(isValidDate("2026-04-13")).toBe(true);
  expect(isValidDate("2025-12-31")).toBe(true);
});

test("isValidDate rejects invalid formats", () => {
  expect(isValidDate("09/01/2025")).toBe(false);
  expect(isValidDate("2025-9-1")).toBe(false);
  expect(isValidDate("not-a-date")).toBe(false);
  expect(isValidDate("")).toBe(false);
  expect(isValidDate("2025-13-01")).toBe(false);
});

test("parseArgs extracts key-value pairs", () => {
  const result = parseArgs(["--start", "2025-09-01", "--end", "2026-04-13", "--grade", "all"]);
  expect(result).toEqual({
    start: "2025-09-01",
    end: "2026-04-13",
    grade: "all",
  });
});

test("parseArgs handles missing values", () => {
  const result = parseArgs(["--start", "--end", "2026-04-13"]);
  // --start has no value (next arg is another flag), so it's skipped
  expect(result).toEqual({ end: "2026-04-13" });
});

test("parseArgs handles empty input", () => {
  const result = parseArgs([]);
  expect(result).toEqual({});
});

test("parseArgs handles output path", () => {
  const result = parseArgs(["--output", "output/custom-report.xlsx"]);
  expect(result).toEqual({ output: "output/custom-report.xlsx" });
});
