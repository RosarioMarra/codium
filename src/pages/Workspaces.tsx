import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FolderGit2, Plus, LogIn, Users, Globe } from 'lucide-react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Workspace } from '../lib/types';
import { getLanguage } from '../lib/languages';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Modal, Spinner, Textarea, formatDate } from '../components/ui';
import LanguageSelect from '../components/LanguageSelect';

type WsRow = Workspace & { workspace_members: { count: number }[] };

export default function Workspaces() {
  const { session } = useAuth();
  const nav = useNavigate();
  const [list, setList] = useState<WsRow[] | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  useEffect(() => {
    supabase
      .from('workspaces')
      .select('*, workspace_members(count)')
      .order('updated_at', { ascending: false })
      .then(({ data }) => setList((data as WsRow[]) ?? []));
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Progetti</h1>
          <p className="text-zinc-400">Spazi di lavoro multi-file con editing collaborativo in tempo reale.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setShowJoin(true)}><LogIn className="size-4" /> Entra con codice</Button>
          <Button onClick={() => setShowNew(true)}><Plus className="size-4" /> Nuovo progetto</Button>
        </div>
      </div>
      {!list ? <Spinner /> : list.length === 0 ? (
        <Empty icon={<FolderGit2 className="size-10" />} title="Nessun progetto">Crea un progetto e invita i tuoi compagni per programmare insieme.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((w) => (
            <Link key={w.id} to={`/workspaces/${w.id}`}>
              <Card className="h-full space-y-2 p-4 transition hover:border-zinc-600">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{w.name}</h3>
                  <Badge color="blue">{getLanguage(w.language).label}</Badge>
                </div>
                <p className="line-clamp-2 text-sm text-zinc-400">{w.description || '—'}</p>
                <div className="flex items-center gap-3 text-xs text-zinc-500">
                  <span className="flex items-center gap-1"><Users className="size-3.5" /> {w.workspace_members?.[0]?.count ?? 1}</span>
                  {w.is_public && <span className="flex items-center gap-1"><Globe className="size-3.5" /> pubblico</span>}
                  {w.owner_id !== session!.user.id && <Badge>Condiviso con te</Badge>}
                  <span className="ml-auto">{formatDate(w.updated_at)}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <NewWorkspaceModal open={showNew} onClose={() => setShowNew(false)} onCreated={(id) => nav(`/workspaces/${id}`)} />
      <JoinWorkspaceModal open={showJoin} onClose={() => setShowJoin(false)} onJoined={(id) => nav(`/workspaces/${id}`)} />
    </div>
  );
}

function NewWorkspaceModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { session } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState('python');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await supabase.from('workspaces').insert({ name, description, language, owner_id: session!.user.id }).select('id').single();
      if (error) throw error;
      const lang = getLanguage(language);
      const f = await supabase.from('workspace_files').insert({ workspace_id: data.id, path: lang.mainFile, content: lang.template, updated_by: session!.user.id });
      if (f.error) throw f.error;
      onCreated(data.id);
    } catch (ex) {
      setError(errMsg(ex));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Nuovo progetto">
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <Field label="Nome"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Gioco del tris" /></Field>
        <Field label="Descrizione"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="Linguaggio principale"><LanguageSelect value={language} onChange={setLanguage} /></Field>
        <Button type="submit" loading={loading} className="w-full">Crea progetto</Button>
      </form>
    </Modal>
  );
}

function JoinWorkspaceModal({ open, onClose, onJoined }: { open: boolean; onClose: () => void; onJoined: (id: string) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.rpc('join_workspace', { code });
    setLoading(false);
    if (error) return setError(errMsg(error));
    onJoined(data as string);
  };
  return (
    <Modal open={open} onClose={onClose} title="Entra in un progetto">
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <Field label="Codice invito"><Input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono tracking-widest" /></Field>
        <Button type="submit" loading={loading} className="w-full">Entra</Button>
      </form>
    </Modal>
  );
}
