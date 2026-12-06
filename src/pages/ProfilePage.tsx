import { useEffect, useState, type FormEvent } from 'react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { Avatar, Button, Card, ErrorBox, Field, Input, Textarea } from '../components/ui';

interface Stats { classes: number; submissions: number; passed: number; workspaces: number }

export default function ProfilePage() {
  const { profile, session, refreshProfile } = useAuth();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [role, setRole] = useState(profile?.role ?? 'student');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [pw, setPw] = useState('');

  useEffect(() => {
    if (!profile) return;
    setUsername(profile.username); setFullName(profile.full_name ?? ''); setBio(profile.bio ?? ''); setRole(profile.role);
  }, [profile]);

  useEffect(() => {
    const uid = session!.user.id;
    (async () => {
      const [c, s, p, w] = await Promise.all([
        supabase.from('class_members').select('*', { count: 'exact', head: true }).eq('user_id', uid),
        supabase.from('submissions').select('*', { count: 'exact', head: true }).eq('user_id', uid),
        supabase.from('submissions').select('exercise_id').eq('user_id', uid).eq('status', 'passed'),
        supabase.from('workspace_members').select('*', { count: 'exact', head: true }).eq('user_id', uid),
      ]);
      setStats({ classes: c.count ?? 0, submissions: s.count ?? 0, passed: new Set((p.data ?? []).map((x) => x.exercise_id)).size, workspaces: w.count ?? 0 });
    })();
  }, [session]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null); setMsg(null);
    const { error } = await supabase.from('profiles').update({ username, full_name: fullName, bio, role }).eq('id', session!.user.id);
    setSaving(false);
    if (error) return setError(error.code === '23505' ? 'Username già in uso.' : errMsg(error));
    await refreshProfile();
    setMsg('Profilo aggiornato.');
  };

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setError(errMsg(error));
    setPw('');
    setMsg('Password aggiornata.');
  };

  if (!profile) return null;
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex items-center gap-4">
        <Avatar name={profile.full_name || profile.username} size={64} />
        <div>
          <h1 className="text-2xl font-bold">{profile.full_name || profile.username}</h1>
          <p className="text-zinc-400">@{profile.username} · {session!.user.email}</p>
        </div>
      </div>
      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Classi', stats.classes], ['Consegne', stats.submissions], ['Esercizi risolti', stats.passed], ['Progetti', stats.workspaces]].map(([l, v]) => (
            <Card key={l} className="p-4"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-zinc-500">{l}</p></Card>
          ))}
        </div>
      )}
      <ErrorBox error={error} />
      {msg && <div className="rounded-md bg-emerald-950/50 px-3 py-2 text-sm text-emerald-300">{msg}</div>}
      <Card className="p-5">
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Username"><Input value={username} onChange={(e) => setUsername(e.target.value)} required pattern="[a-zA-Z0-9_.\-]{3,32}" /></Field>
            <Field label="Nome completo"><Input value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
          </div>
          <Field label="Bio"><Textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} /></Field>
          <Field label="Ruolo" hint="I docenti possono creare classi ed esercizi.">
            <div className="flex gap-2">
              {(['student', 'teacher'] as const).map((r) => (
                <button type="button" key={r} onClick={() => setRole(r)} className={`rounded-md border px-3 py-1.5 text-sm ${role === r ? 'border-indigo-500 bg-indigo-500/10' : 'border-zinc-700 text-zinc-400'}`}>
                  {r === 'student' ? 'Studente' : 'Docente'}
                </button>
              ))}
            </div>
          </Field>
          <Button type="submit" loading={saving}>Salva</Button>
        </form>
      </Card>
      <Card className="p-5">
        <form onSubmit={changePw} className="flex items-end gap-2">
          <div className="flex-1"><Field label="Nuova password"><Input type="password" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} required /></Field></div>
          <Button type="submit" variant="secondary">Cambia password</Button>
        </form>
      </Card>
    </div>
  );
}
