import { test, expect } from "bun:test";
import { mergeReports } from "../src/data/merge";
import type { StudentPoints, StudentInfractions, ReportConfig } from "../src/types";

const baseConfig: ReportConfig = {
  startDate: "09-01-2025",
  endDate: "04-13-2026",
  grade: "all",
  outputPath: "output/test.xlsx",
  headed: false,
  username: "test",
  password: "test",
  baseUrl: "https://example.com",
};

test("merges points and infractions by student ID", () => {
  const points: StudentPoints[] = [
    {
      studentId: "S001",
      firstName: "John",
      lastName: "Doe",
      homeroom: "101",
      house: "Alpha",
      grade: "9",
      totalPoints: 100,
    },
    {
      studentId: "S002",
      firstName: "Jane",
      lastName: "Smith",
      homeroom: "102",
      house: "Beta",
      grade: "10",
      totalPoints: 80,
    },
  ];

  const infractions: StudentInfractions[] = [
    { studentId: "S001", firstName: "John", lastName: "Doe", totalInfractions: 10 },
    { studentId: "S002", firstName: "Jane", lastName: "Smith", totalInfractions: 5 },
  ];

  const result = mergeReports(points, infractions, baseConfig);

  expect(result).toHaveLength(2);

  expect(result[0]!.studentId).toBe("S001");
  expect(result[0]!.totalPoints).toBe(100);
  expect(result[0]!.percentage).toBeCloseTo(0.9); // (100 - 10) / 100
  expect(result[0]!.timePeriod).toBe("09-01-2025 to 04-13-2026");

  expect(result[1]!.studentId).toBe("S002");
  expect(result[1]!.totalPoints).toBe(80);
  expect(result[1]!.percentage).toBeCloseTo(0.9375); // (80 - 5) / 80
});

test("handles students with points but no infractions", () => {
  const points: StudentPoints[] = [
    {
      studentId: "S001",
      firstName: "John",
      lastName: "Doe",
      homeroom: "101",
      house: "Alpha",
      grade: "9",
      totalPoints: 50,
    },
  ];

  const infractions: StudentInfractions[] = [];

  const result = mergeReports(points, infractions, baseConfig);

  expect(result).toHaveLength(1);
  expect(result[0]!.percentage).toBeCloseTo(1.0); // (50 - 0) / 50
});

test("handles zero total points without division by zero", () => {
  const points: StudentPoints[] = [
    {
      studentId: "S001",
      firstName: "John",
      lastName: "Doe",
      homeroom: "101",
      house: "Alpha",
      grade: "9",
      totalPoints: 0,
    },
  ];

  const infractions: StudentInfractions[] = [
    { studentId: "S001", firstName: "John", lastName: "Doe", totalInfractions: 5 },
  ];

  const result = mergeReports(points, infractions, baseConfig);

  expect(result).toHaveLength(1);
  expect(result[0]!.percentage).toBe(0);
});

test("handles negative percentage when infractions exceed points", () => {
  const points: StudentPoints[] = [
    {
      studentId: "S001",
      firstName: "John",
      lastName: "Doe",
      homeroom: "101",
      house: "Alpha",
      grade: "9",
      totalPoints: 10,
    },
  ];

  const infractions: StudentInfractions[] = [
    { studentId: "S001", firstName: "John", lastName: "Doe", totalInfractions: 20 },
  ];

  const result = mergeReports(points, infractions, baseConfig);

  expect(result).toHaveLength(1);
  expect(result[0]!.percentage).toBeCloseTo(-1.0); // (10 - 20) / 10
});

test("matches student IDs case-insensitively", () => {
  const points: StudentPoints[] = [
    {
      studentId: "S001",
      firstName: "John",
      lastName: "Doe",
      homeroom: "101",
      house: "Alpha",
      grade: "9",
      totalPoints: 100,
    },
  ];

  const infractions: StudentInfractions[] = [
    { studentId: "s001", firstName: "John", lastName: "Doe", totalInfractions: 15 },
  ];

  const result = mergeReports(points, infractions, baseConfig);

  expect(result).toHaveLength(1);
  expect(result[0]!.percentage).toBeCloseTo(0.85); // (100 - 15) / 100
});

test("handles empty inputs", () => {
  const result = mergeReports([], [], baseConfig);
  expect(result).toHaveLength(0);
});

test("preserves all student fields in merged output", () => {
  const points: StudentPoints[] = [
    {
      studentId: "S001",
      firstName: "John",
      lastName: "Doe",
      homeroom: "Room 101",
      house: "Phoenix",
      grade: "11",
      totalPoints: 200,
    },
  ];

  const infractions: StudentInfractions[] = [
    { studentId: "S001", firstName: "John", lastName: "Doe", totalInfractions: 30 },
  ];

  const result = mergeReports(points, infractions, baseConfig);

  expect(result[0]).toEqual({
    timePeriod: "09-01-2025 to 04-13-2026",
    studentId: "S001",
    firstName: "John",
    lastName: "Doe",
    homeroom: "Room 101",
    house: "Phoenix",
    grade: "11",
    totalPoints: 200,
    percentage: 0.85, // (200 - 30) / 200
  });
});
