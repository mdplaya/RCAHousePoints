export interface StudentPoints {
  studentId: string;
  firstName: string;
  lastName: string;
  homeroom: string;
  house: string;
  grade: string;
  totalPoints: number;
}

export interface StudentInfractions {
  studentId: string;
  firstName: string;
  lastName: string;
  totalInfractions: number;
}

export interface MergedStudentRecord {
  timePeriod: string;
  studentId: string;
  firstName: string;
  lastName: string;
  homeroom: string;
  house: string;
  grade: string;
  totalPoints: number;
  percentage: number;
}

export interface ReportConfig {
  startDate: string;
  endDate: string;
  grade: string;
  outputPath: string;
  headed: boolean;
  username: string;
  password: string;
  baseUrl: string;
}
