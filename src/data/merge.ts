import type {
  StudentPoints,
  StudentInfractions,
  MergedStudentRecord,
  ReportConfig,
} from "../types";

export function mergeReports(
  points: StudentPoints[],
  infractions: StudentInfractions[],
  config: ReportConfig
): MergedStudentRecord[] {
  const timePeriod = `${config.startDate} to ${config.endDate}`;

  // Build a lookup map of infractions by student identifier
  const infractionsMap = new Map<string, number>();
  for (const inf of infractions) {
    const key = inf.studentId.trim().toLowerCase();
    infractionsMap.set(key, (infractionsMap.get(key) ?? 0) + inf.totalInfractions);
  }

  // Track which infraction students were matched
  const matchedInfractionKeys = new Set<string>();

  const merged: MergedStudentRecord[] = points.map((student) => {
    const key = student.studentId.trim().toLowerCase();
    const studentInfractions = infractionsMap.get(key) ?? 0;
    matchedInfractionKeys.add(key);

    const totalPoints = student.totalPoints;
    const percentage =
      totalPoints > 0
        ? (totalPoints - studentInfractions) / totalPoints
        : 0;

    return {
      timePeriod,
      studentId: student.studentId,
      firstName: student.firstName,
      lastName: student.lastName,
      homeroom: student.homeroom,
      house: student.house,
      grade: student.grade,
      totalPoints,
      percentage,
    };
  });

  // Log any unmatched infractions (students with infractions but no points)
  let unmatchedCount = 0;
  for (const inf of infractions) {
    const key = inf.studentId.trim().toLowerCase();
    if (key && !matchedInfractionKeys.has(key)) {
      unmatchedCount++;
      if (unmatchedCount <= 5) {
        console.warn(
          `Warning: Student ID "${inf.studentId}" has infractions but no points record.`
        );
      }
    }
  }
  if (unmatchedCount > 5) {
    console.warn(`  ... and ${unmatchedCount - 5} more unmatched infraction records.`);
  }

  return merged;
}
