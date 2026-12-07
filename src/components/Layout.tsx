import { NavLink, Outlet, Link } from 'react-router-dom';
import { Code2, LayoutDashboard, FolderGit2, Play, ArrowLeftRight } from 'lucide-react';
import { update, useData } from '../lib/store';
import { Avatar } from './ui';

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/workspaces', label: 'Progetti', icon: FolderGit2 },
  { to: '/playground', label: 'Playground', icon: Play },
];

export default function Layout() {
  const profile = useData((d) => d.profile)!;
  const switchRole = () =>
    update((d) => {
      d.profile!.role = d.profile!.role === 'teacher' ? 'student' : 'teacher';
    });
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
          <button
            onClick={switchRole}
            title="Cambia modalità"
            className="flex items-center gap-1.5 rounded-md border border-zinc-800 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <ArrowLeftRight className="size-3.5" />
            <span className="hidden md:inline">Modalità:</span> <b>{profile.role === 'teacher' ? 'Docente' : 'Studente'}</b>
          </button>
          <Link to="/profile" className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-zinc-800">
            <Avatar name={profile.name} size={24} />
            <span className="hidden text-sm text-zinc-300 md:inline">{profile.name}</span>
          </Link>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
