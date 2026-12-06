import { NavLink, Outlet, Link } from 'react-router-dom';
import { Code2, LayoutDashboard, FolderGit2, Play, LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Avatar } from './ui';

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/workspaces', label: 'Progetti', icon: FolderGit2 },
  { to: '/playground', label: 'Playground', icon: Play },
];

export default function Layout() {
  const { profile, signOut } = useAuth();
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-zinc-800 bg-zinc-950 px-4">
        <Link to="/" className="mr-4 flex items-center gap-2 font-bold tracking-tight">
          <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-600"><Code2 className="size-4" /></span>
          Codium
        </Link>
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-100'}`
            }
          >
            <Icon className="size-4" /> <span className="hidden sm:inline">{label}</span>
          </NavLink>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {profile && (
            <Link to="/profile" className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-zinc-800">
              <Avatar name={profile.full_name || profile.username} size={24} />
              <span className="hidden text-sm text-zinc-300 md:inline">{profile.username}</span>
              {profile.role === 'teacher' && <span className="hidden rounded bg-indigo-500/20 px-1.5 text-[10px] font-semibold uppercase text-indigo-300 md:inline">Docente</span>}
            </Link>
          )}
          <button onClick={signOut} title="Esci" className="rounded-md p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100">
            <LogOut className="size-4" />
          </button>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
