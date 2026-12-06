import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from './hooks/useAuth';
import { isConfigured } from './lib/supabase';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ClassPage from './pages/ClassPage';
import ExerciseEditor from './pages/ExerciseEditor';
import ExerciseSolve from './pages/ExerciseSolve';
import SubmissionsReview from './pages/SubmissionsReview';
import WorkspacePage from './pages/WorkspacePage';
import Workspaces from './pages/Workspaces';
import Playground from './pages/Playground';
import ProfilePage from './pages/ProfilePage';
import JoinPage from './pages/JoinPage';
import SetupNeeded from './pages/SetupNeeded';

function Protected({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  return <>{children}</>;
}

export default function App() {
  if (!isConfigured) return <SetupNeeded />;
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="classes/:classId" element={<ClassPage />} />
        <Route path="classes/:classId/exercises/new" element={<ExerciseEditor />} />
        <Route path="exercises/:exerciseId" element={<ExerciseSolve />} />
        <Route path="exercises/:exerciseId/edit" element={<ExerciseEditor />} />
        <Route path="exercises/:exerciseId/submissions" element={<SubmissionsReview />} />
        <Route path="workspaces" element={<Workspaces />} />
        <Route path="workspaces/:workspaceId" element={<WorkspacePage />} />
        <Route path="playground" element={<Playground />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="join/:kind/:code" element={<JoinPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
