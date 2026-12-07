export type Role = 'student' | 'teacher';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type SubmissionStatus = 'passed' | 'failed' | 'error';

export interface Profile {
  id: string;
  name: string;
  role: Role;
  createdAt: string;
}

export interface ClassRow {
  id: string;
  name: string;
  description: string;
  color: string;
  /** "teacher" se la classe è stata creata qui, "student" se importata da un pacchetto */
  myRole: Role;
  teacherName: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Announcement {
  id: string;
  classId: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface TestCase {
  id: string;
  name: string;
  input: string;
  expected_output: string;
  is_hidden: boolean;
  weight: number;
}

export interface Exercise {
  id: string;
  classId: string;
  title: string;
  description: string;
  language: string;
  starterCode: string;
  solution?: string; // presente solo per il docente
  difficulty: Difficulty;
  points: number;
  dueAt: string | null;
  published: boolean;
  position: number;
  tests: TestCase[];
  createdAt: string;
  updatedAt: string;
}

export interface TestResult {
  name: string;
  passed: boolean;
  hidden: boolean;
  input?: string;
  expected?: string;
  actual: string;
  stderr: string;
  timeMs: number;
}

export interface Submission {
  id: string;
  exerciseId: string;
  classId: string;
  studentId: string;
  studentName: string;
  language: string;
  code: string;
  status: SubmissionStatus;
  passed: number;
  total: number;
  score: number;
  results: TestResult[];
  feedback: string | null;
  grade: number | null;
  gradedAt: string | null;
  createdAt: string;
}

export interface WsFile {
  path: string;
  content: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  language: string;
  files: WsFile[];
  entry: string | null;
  /** Stato CRDT (Yjs) codificato in base64: mantiene l'identità del documento tra le sessioni */
  yState?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  body: string;
  at: string;
}
