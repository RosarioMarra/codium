export type AppRole = 'student' | 'teacher';
export type ClassRole = 'student' | 'teacher';
export type WorkspaceRole = 'owner' | 'editor' | 'viewer';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type SubmissionStatus = 'pending' | 'passed' | 'failed' | 'error';

export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  role: AppRole;
  created_at: string;
}

export interface ClassRow {
  id: string;
  name: string;
  description: string | null;
  color: string;
  join_code: string;
  owner_id: string;
  archived: boolean;
  created_at: string;
}

export interface ClassMember {
  class_id: string;
  user_id: string;
  role: ClassRole;
  joined_at: string;
  profiles?: Profile;
}

export interface Announcement {
  id: string;
  class_id: string;
  author_id: string;
  title: string;
  body: string;
  created_at: string;
  profiles?: Pick<Profile, 'username' | 'full_name'>;
}

export interface Exercise {
  id: string;
  class_id: string;
  title: string;
  description: string;
  language: string;
  starter_code: string;
  difficulty: Difficulty;
  points: number;
  due_at: string | null;
  published: boolean;
  position: number;
  created_by: string;
  created_at: string;
}

export interface TestCase {
  id: string;
  exercise_id: string;
  name: string;
  input: string;
  expected_output: string;
  is_hidden: boolean;
  weight: number;
  position: number;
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
  exercise_id: string;
  user_id: string;
  language: string;
  code: string;
  status: SubmissionStatus;
  passed_tests: number;
  total_tests: number;
  score: number;
  results: TestResult[];
  feedback: string | null;
  grade: number | null;
  graded_at: string | null;
  created_at: string;
  profiles?: Pick<Profile, 'username' | 'full_name'>;
}

export interface Workspace {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  class_id: string | null;
  language: string;
  invite_code: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMember {
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  profiles?: Profile;
}

export interface WorkspaceFile {
  id: string;
  workspace_id: string;
  path: string;
  content: string;
  updated_at: string;
}

export interface Message {
  id: string;
  workspace_id: string;
  user_id: string;
  body: string;
  created_at: string;
}
