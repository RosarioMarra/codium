import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, Download, Trash2, ArchiveRestore } from 'lucide-react';
import { resetAll, update, useData } from '../lib/store';
import { exportBackup, importPackage } from '../lib/share';
import { Avatar, Button, Card, Field, Input } from '../components/ui';
import { ExportModal, ImportModal, useDialog } from '../components/dialogs';

export default function ProfilePage() {
  const profile = useData((d) => d.profile)!;
  const classes = useData((d) => d.classes);
  const subs = useData((d) => d.submissions);
  const workspaces = useData((d) => d.workspaces);
  const nav = useNavigate();
  const dlg = useDialog();
  const [name, setName] = useState(profile.name);
  const [saved, setSaved] = useState(false);
  const [backup, setBackup] = useState<string | null>(null);
  const [showRestore, setShowRestore] = useState(false);

  const mySubs = useMemo(() => subs.filter((s) => s.studentId === profile.id), [subs, profile.id]);
  const solved = useMemo(() => new Set(mySubs.filter((s) => s.status === 'passed').map((s) => s.exerciseId)).size, [mySubs]);
  const archived = classes.filter((c) => c.archived);

  const save = (e: FormEvent) => {
    e.preventDefault();
    update((d) => {
      d.profile!.name = name.trim();
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const stats: [string, number][] = [
    ['Classi', classes.length],
    ['Consegne', mySubs.length],
    ['Esercizi risolti', solved],
    ['Progetti', workspaces.length],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex items-center gap-4">
        <Avatar name={profile.name} size={64} />
        <div>
          <h1 className="text-2xl font-bold">{profile.name}</h1>
          <p className="text-zinc-400">Modalità {profile.role === 'teacher' ? 'docente' : 'studente'} · i dati sono salvati in questo browser</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([l, v]) => (
          <Card key={l} className="p-4"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-zinc-500">{l}</p></Card>
        ))}
      </div>

      <Card className="p-5">
        <form onSubmit={save} className="space-y-4">
          <Field label="Nome visualizzato" hint="Compare nelle consegne, nella chat e nelle sessioni live.">
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          </Field>
          <Field label="Modalità">
            <div className="flex gap-2">
              {(['student', 'teacher'] as const).map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => update((d) => { d.profile!.role = r; })}
                  className={`rounded-md border px-3 py-1.5 text-sm ${profile.role === r ? 'border-indigo-500 bg-indigo-500/10' : 'border-zinc-700 text-zinc-400'}`}
                >
                  {r === 'student' ? 'Studente' : 'Docente'}
                </button>
              ))}
            </div>
          </Field>
          <Button type="submit" disabled={!name.trim()}>{saved ? 'Salvato!' : 'Salva'}</Button>
        </form>
      </Card>

      {archived.length > 0 && (
        <Card className="space-y-2 p-5">
          <h3 className="font-semibold">Classi archiviate</h3>
          {archived.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{c.name}</span>
              <Button size="sm" variant="secondary" onClick={() => update((d) => { d.classes = d.classes.map((x) => (x.id === c.id ? { ...x, archived: false } : x)); })}>
                <ArchiveRestore className="size-3.5" /> Ripristina
              </Button>
            </div>
          ))}
        </Card>
      )}

      <Card className="space-y-3 p-5">
        <h3 className="font-semibold">Backup</h3>
        <p className="text-sm text-zinc-400">I dati vivono solo in questo browser: esporta un backup per non perderli o per spostarli su un altro computer.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setBackup(exportBackup())}><Upload className="size-4" /> Esporta backup</Button>
          <Button variant="secondary" onClick={() => setShowRestore(true)}><Download className="size-4" /> Ripristina backup</Button>
          <Button variant="danger" onClick={async () => {
            if (!(await dlg.confirm('Cancellare classi, esercizi, consegne e progetti da questo browser? Il profilo resta.', { danger: true }))) return;
            resetAll();
            nav('/');
          }}><Trash2 className="size-4" /> Cancella tutti i dati</Button>
        </div>
      </Card>

      {backup !== null && (
        <ExportModal open onClose={() => setBackup(null)} title="Backup completo" description="Conserva questo testo: con “Ripristina backup” ricrea tutti i tuoi dati." text={backup} filename="codium_backup.json" />
      )}
      <ImportModal
        open={showRestore}
        onClose={() => setShowRestore(false)}
        title="Ripristina backup"
        description="Attenzione: il backup sostituisce tutti i dati attuali di questo browser."
        onImport={(text) => {
          const r = importPackage(text);
          void dlg.alert(r.message, 'Fatto');
          if (r.goTo) nav(r.goTo);
        }}
      />
    </div>
  );
}
