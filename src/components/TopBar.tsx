import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FolderCode, ShieldCheck, LogOut, Moon, Sun, ChevronDown, UserRound } from 'lucide-react';
import { logout, useAuth } from '../lib/auth';
import { setSettings, useSettings } from '../lib/settings';
import { Avatar } from './ui';
import { LogoMark } from './LogoMark';
import { InstallButton } from './InstallButton';

export function Logo({ small }: { small?: boolean }) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="Codium, pagina iniziale">
      <LogoMark size={small ? 28 : 32} className="text-ide-fg" />
      <span className={`font-bold tracking-tight max-[420px]:hidden ${small ? 'text-base' : 'text-lg'}`}>Codium</span>
    </Link>
  );
}

export const ROLE_LABEL = { student: 'Studente', teacher: 'Docente', master: 'Master' } as const;

export function RoleBadge({ role }: { role: keyof typeof ROLE_LABEL }) {
  const cls = role === 'master' ? 'bg-amber-500/15 text-amber-500' : role === 'teacher' ? 'bg-ide-accent/15 text-ide-accent' : 'bg-ide-ok/15 text-ide-ok';
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${cls}`}>{ROLE_LABEL[role]}</span>;
}

export default function TopBar() {
  const { user, profile, isMaster, loading } = useAuth();
  const settings = useSettings();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', h);
    return () => window.removeEventListener('mousedown', h);
  }, [open]);

  const nav = (to: string, label: string, Icon: typeof LayoutDashboard) => (
    <NavLink
      to={to}
      className={({ isActive }) => `flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition ${isActive ? 'bg-ide-active text-ide-fg' : 'text-ide-muted hover:bg-ide-hover hover:text-ide-fg'}`}
    >
      <Icon className="size-4" /> <span className="hidden sm:inline">{label}</span>
    </NavLink>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-ide-border bg-ide-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Logo />
        <nav className="ml-2 flex items-center gap-1 sm:ml-4">
          {profile && nav('/dashboard', 'Area personale', LayoutDashboard)}
          {nav('/progetti', 'Editor', FolderCode)}
          {isMaster && nav('/admin', 'Amministrazione', ShieldCheck)}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <InstallButton
            label="Installa"
            className="flex h-8 items-center gap-1.5 rounded-md border border-ide-border px-2.5 text-sm font-medium text-ide-muted hover:bg-ide-hover hover:text-ide-fg [&>span]:hidden md:[&>span]:inline"
          />
          <button
            className="flex size-8 items-center justify-center rounded-md text-ide-muted hover:bg-ide-hover"
            title="Cambia tema"
            aria-label="Cambia tema"
            onClick={() => setSettings({ theme: settings.theme === 'light' ? 'dark' : 'light' })}
          >
            {settings.theme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4" />}
          </button>
          {!loading && !user && (
            <>
              <Link to="/accedi" className="rounded-md px-2 py-1.5 text-sm font-medium text-ide-muted hover:text-ide-fg sm:px-3">Accedi</Link>
              <Link to="/accedi?registrati" className="hidden rounded-md bg-ide-accent sm:inline-block px-3 py-1.5 text-sm font-semibold text-ide-accent-fg hover:brightness-110">Registrati</Link>
            </>
          )}
          {user && (
            <div className="relative" ref={menuRef}>
              <button onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-full py-1 pr-2 pl-1 hover:bg-ide-hover" aria-label="Menu utente">
                {user.photoURL ? <img src={user.photoURL} alt="" className="size-7 rounded-full" referrerPolicy="no-referrer" /> : <Avatar name={profile?.name ?? user.email ?? '?'} size={28} />}
                <span className="hidden max-w-32 truncate text-sm font-medium md:inline">{profile?.name ?? user.displayName ?? user.email}</span>
                <ChevronDown className="size-3.5 text-ide-dim" />
              </button>
              {open && (
                <div className="animate-fade-in absolute right-0 mt-2 w-64 overflow-hidden rounded-xl border border-ide-border bg-ide-raised shadow-2xl">
                  <div className="border-b border-ide-border p-3">
                    <div className="truncate font-semibold">{profile?.name ?? user.displayName}</div>
                    <div className="truncate text-xs text-ide-dim">{user.email}</div>
                    {profile && <div className="mt-1.5"><RoleBadge role={profile.role} /></div>}
                  </div>
                  <div className="p-1">
                    <MenuItem onClick={() => { setOpen(false); navigate('/dashboard'); }} icon={<UserRound className="size-4" />}>Area personale</MenuItem>
                    <MenuItem onClick={() => { setOpen(false); void logout().then(() => navigate('/')); }} icon={<LogOut className="size-4" />}>Esci</MenuItem>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function MenuItem({ onClick, icon, children }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ide-fg hover:bg-ide-hover">
      <span className="text-ide-muted">{icon}</span>
      {children}
    </button>
  );
}
