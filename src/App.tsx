import { Navigate, Route, Routes } from 'react-router-dom';
import { useData } from './lib/store';
import Layout from './components/Layout';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import ClassPage from './pages/ClassPage';
import ExerciseEditor from './pages/ExerciseEditor';
import ExerciseSolve from './pages/ExerciseSolve';
import SubmissionsReview from './pages/SubmissionsReview';
import WorkspacePage from './pages/WorkspacePage';
import Workspaces from './pages/Workspaces';
import Playground from './pages/Playground';
import ProfilePage from './pages/ProfilePage';

export default function App() {
  const profile = useData((d) => d.profile);
  if (!profile) return <Onboarding />;
  return (
    <Routes>
      <Route element={<Layout />}>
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
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
