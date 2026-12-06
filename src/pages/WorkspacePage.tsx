import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import { MonacoBinding } from 'y-monaco';
import * as Y from 'yjs';
import {
  ArrowLeft, Play, FilePlus, FileCode2, Pencil, Trash2, MessageSquare, Users, Send, Copy, GitFork, Settings, Star, Wifi, WifiOff, Loader2, UserPlus,
} from 'lucide-react';
import { supabase, errMsg } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Message, Profile, Workspace, WorkspaceFile, WorkspaceMember, WorkspaceRole } from '../lib/types';
import { getLanguage, languageFromPath } from '../lib/languages';
import { runCode, type RunResult } from '../lib/runners';
import { SupabaseYjsProvider, type PeerInfo } from '../lib/collab';
import { Avatar, Badge, Button, ErrorBox, Input, Modal, Select, Spinner, Textarea, formatDate } from '../components/ui';
import CodeEditor from '../components/CodeEditor';
import OutputPanel from '../components/OutputPanel';
import LanguageSelect from '../components/LanguageSelect';

type Status = 'connecting' | 'online' | 'offline' | 'solo';

export default function WorkspacePage() {
  const { workspaceId } = useParams();
  const { session, profile } = useAuth();
  const uid = session!.user.id;
  const nav = useNavigate();

  const [ws, setWs] = useState<Workspace | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [provider, setProvider] = useState<SupabaseYjsProvider | null>(null);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [stdin, setStdin] = useState('');
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [side, setSide] = useState<'chat' | 'people'>('chat');
  const [showSettings, setShowSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const runRef = useRef<() => void>(() => {});

  const myRole: WorkspaceRole | undefined = members.find((m) => m.user_id === uid)?.role;
  const canEdit = myRole === 'owner' || myRole === 'editor';

  /* ---------------- caricamento dati ---------------- */
  const loadMembers = useCallback(async () => {
    const { data } = await supabase.from('workspace_members').select('*, profiles(*)').eq('workspace_id', workspaceId);
    setMembers((data as WorkspaceMember[]) ?? []);
    return (data as WorkspaceMember[]) ?? [];
  }, [workspaceId]);

  useEffect(() => {
    let cancelled = false;
    let prov: SupabaseYjsProvider | null = null;
    (async () => {
      const { data: w, error } = await supabase.from('workspaces').select('*').eq('id', workspaceId).maybeSingle();
      if (cancelled) return;
      if (error || !w) { setError(error ? errMsg(error) : 'Progetto non trovato o accesso negato.'); return; }
      setWs(w as Workspace);
      const [mem, { data: f }] = await Promise.all([
        loadMembers(),
        supabase.from('workspace_files').select('*').eq('workspace_id', workspaceId).order('path'),
      ]);
      if (cancelled) return;
      const list = (f as WorkspaceFile[]) ?? [];
      setFiles(list);
      const main = list.find((x) => x.path === getLanguage((w as Workspace).language).mainFile)?.path ?? list[0]?.path ?? null;
      setActive(main);
      setEntry(main);

      const member = mem.some((m) => m.user_id === uid);
      if (!member) { setStatus('solo'); setLoaded(true); return; }

      prov = new SupabaseYjsProvider(workspaceId!, { id: uid, name: profile?.username ?? 'utente' });
      try {
        const hadPeers = await prov.connect();
        if (cancelled) return;
        if (!hadPeers) prov.seed(list);
        setStatus('online');
      } catch {
        if (cancelled) return;
        prov.seed(list);
        setStatus('offline');
      }
      setProvider(prov);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
      prov?.destroy();
      setProvider(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, uid]);

  /* ---------------- presenza + colori cursori ---------------- */
  useEffect(() => {
    if (!provider) return;
    const style = document.createElement('style');
    document.head.appendChild(style);
    const update = () => {
      const p = provider.peers();
      setPeers(p);
      style.textContent = p
        .map((x) => `.yRemoteSelection-${x.clientId}{background-color:${x.color}}.yRemoteSelectionHead-${x.clientId}{border-color:${x.color}}.yRemoteSelectionHead-${x.clientId}::after{content:'${x.name.replace(/'/g, '')}';position:absolute;top:-1.3em;left:-2px;font-size:10px;padding:0 4px;border-radius:3px;white-space:nowrap;color:#fff;background:${x.color}}`)
        .join('\n');
    };
    provider.awareness.on('change', update);
    update();
    return () => {
      provider.awareness.off('change', update);
      style.remove();
    };
  }, [provider]);

  /* ---------------- salvataggio automatico ---------------- */
  useEffect(() => {
    if (!provider || !canEdit) return;
    const dirty = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = async () => {
      const paths = [...dirty];
      dirty.clear();
      if (!paths.length) return;
      setSaving(true);
      await Promise.all(
        paths.map((path) =>
          supabase.from('workspace_files').update({ content: provider.text(path).toString(), updated_by: uid }).eq('workspace_id', workspaceId).eq('path', path),
        ),
      );
      setSaving(false);
    };
    const onTx = (tr: Y.Transaction) => {
      if (!tr.local || tr.origin === 'seed') return;
      tr.changed.forEach((_k, type) => {
        for (const [name, t] of provider.doc.share) if (t === type) dirty.add(name);
      });
      clearTimeout(timer);
      timer = setTimeout(flush, 1200);
    };
    provider.doc.on('afterTransaction', onTx);
    const beforeUnload = () => void flush();
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      provider.doc.off('afterTransaction', onTx);
      window.removeEventListener('beforeunload', beforeUnload);
      clearTimeout(timer);
      void flush();
    };
  }, [provider, canEdit, uid, workspaceId]);

  /* ---------------- sincronizzazione elenco file ---------------- */
  useEffect(() => {
    const ch = supabase
      .channel(`files:${workspaceId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_files', filter: `workspace_id=eq.${workspaceId}` }, (p) => {
        if (p.eventType === 'INSERT') {
          const f = p.new as WorkspaceFile;
          setFiles((fs) => (fs.some((x) => x.id === f.id) ? fs : [...fs, f].sort((a, b) => a.path.localeCompare(b.path))));
        } else if (p.eventType === 'DELETE') {
          setFiles((fs) => fs.filter((x) => x.id !== (p.old as WorkspaceFile).id));
        } else if (p.eventType === 'UPDATE') {
          const f = p.new as WorkspaceFile;
          setFiles((fs) => fs.map((x) => (x.id === f.id ? { ...x, path: f.path } : x)).sort((a, b) => a.path.localeCompare(b.path)));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_members', filter: `workspace_id=eq.${workspaceId}` }, () => void loadMembers())
      .subscribe();
    return () => void supabase.removeChannel(ch);
  }, [workspaceId, loadMembers]);

  // se il file attivo viene eliminato da un altro utente
  useEffect(() => {
    if (active && files.length && !files.some((f) => f.path === active)) setActive(files[0].path);
    if (entry && files.length && !files.some((f) => f.path === entry)) setEntry(files[0].path);
  }, [files, active, entry]);

  /* ---------------- binding editor <-> Y.Text ---------------- */
  useEffect(() => {
    const editor = editorRef.current;
    if (!provider || !editor || !active || !editorReady) return;
    const model = editor.getModel();
    if (!model) return;
    bindingRef.current?.destroy();
    bindingRef.current = new MonacoBinding(provider.text(active), model, new Set([editor]), provider.awareness);
    provider.setActiveFile(active);
    return () => {
      bindingRef.current?.destroy();
      bindingRef.current = null;
    };
  }, [provider, active, editorReady]);

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
    setEditorReady(true);
  };

  /* ---------------- azioni ---------------- */
  const contentOf = (path: string) => (provider ? provider.text(path).toString() : files.find((f) => f.path === path)?.content ?? '');

  const run = async () => {
    const main = entry ?? active;
    if (!main) return;
    const lang = languageFromPath(main)?.id ?? ws!.language;
    const ordered = [main, ...files.map((f) => f.path).filter((p) => p !== main)];
    setRunning(true);
    setResult(await runCode({ language: lang, files: ordered.map((p) => ({ name: p, content: contentOf(p) })), stdin }));
    setRunning(false);
  };
  runRef.current = run;

  const newFile = async () => {
    const path = prompt('Nome del nuovo file (es. utils.py, src/app.js)')?.trim();
    if (!path) return;
    if (files.some((f) => f.path === path)) return alert('Esiste già un file con questo nome.');
    const { data, error } = await supabase.from('workspace_files').insert({ workspace_id: workspaceId, path, content: '', updated_by: uid }).select('*').single();
    if (error) return alert(errMsg(error));
    setFiles((fs) => (fs.some((x) => x.id === data.id) ? fs : [...fs, data as WorkspaceFile].sort((a, b) => a.path.localeCompare(b.path))));
    setActive(path);
  };

  const renameFile = async (f: WorkspaceFile) => {
    const path = prompt('Nuovo nome', f.path)?.trim();
    if (!path || path === f.path) return;
    if (files.some((x) => x.path === path)) return alert('Esiste già un file con questo nome.');
    const content = contentOf(f.path);
    const { error } = await supabase.from('workspace_files').update({ path, content }).eq('id', f.id);
    if (error) return alert(errMsg(error));
    if (provider) {
      provider.doc.transact(() => {
        const t = provider.text(path);
        if (t.length === 0) t.insert(0, content);
      }, 'seed');
    }
    setFiles((fs) => fs.map((x) => (x.id === f.id ? { ...x, path } : x)));
    if (active === f.path) setActive(path);
    if (entry === f.path) setEntry(path);
  };

  const deleteFile = async (f: WorkspaceFile) => {
    if (!confirm(`Eliminare ${f.path}?`)) return;
    const { error } = await supabase.from('workspace_files').delete().eq('id', f.id);
    if (error) return alert(errMsg(error));
    setFiles((fs) => fs.filter((x) => x.id !== f.id));
  };

  const fork = async () => {
    const { data, error } = await supabase.rpc('fork_workspace', { wid: workspaceId });
    if (error) return alert(errMsg(error));
    nav(`/workspaces/${data}`);
  };

  const onlineUsers = useMemo(() => {
    const m = new Map<string, PeerInfo>();
    for (const p of peers) if (!m.has(p.userId)) m.set(p.userId, p);
    return [...m.values()];
  }, [peers]);

  if (error) return <div className="mx-auto max-w-3xl p-6"><ErrorBox error={error} /></div>;
  if (!ws || !loaded) return <Spinner label="Apertura del progetto…" />;
  const activeLang = (active && languageFromPath(active)?.id) || ws.language;

  return (
    <div className="flex h-full flex-col">
      {/* barra superiore */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <Link to="/workspaces" className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800"><ArrowLeft className="size-4" /></Link>
        <h1 className="font-semibold">{ws.name}</h1>
        <StatusPill status={status} saving={saving} />
        {myRole === 'viewer' && <Badge color="yellow">Sola lettura</Badge>}
        <div className="ml-2 flex -space-x-1.5">
          {onlineUsers.map((p) => (
            <span key={p.userId} title={`${p.name}${p.file ? ` · ${p.file}` : ''}`}><Avatar name={p.name} color={p.color} size={26} /></span>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {entry && (
            <span className="hidden items-center gap-1 text-xs text-zinc-500 md:flex">
              Avvio: <code className="text-zinc-300">{entry}</code>
            </span>
          )}
          <Button size="sm" variant="ghost" onClick={fork} title="Crea una copia personale"><GitFork className="size-3.5" /> Fork</Button>
          {myRole === 'owner' && <Button size="sm" variant="ghost" onClick={() => setShowSettings(true)}><Settings className="size-3.5" /></Button>}
          <Button size="sm" variant="success" onClick={run} loading={running} disabled={!files.length}><Play className="size-3.5" /> Esegui</Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[200px_1fr_300px]">
        {/* esplora file */}
        <aside className="flex min-h-0 flex-col border-r border-zinc-800 bg-zinc-950">
          <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            File
            {canEdit && <button onClick={newFile} title="Nuovo file" className="rounded p-1 hover:bg-zinc-800 hover:text-zinc-200"><FilePlus className="size-4" /></button>}
          </div>
          <div className="flex-1 overflow-auto">
            {files.map((f) => {
              const here = peers.filter((p) => p.file === f.path && p.clientId !== provider?.doc.clientID);
              return (
                <div
                  key={f.id}
                  onClick={() => setActive(f.path)}
                  className={`group flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-sm ${active === f.path ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:bg-zinc-900'}`}
                >
                  <FileCode2 className="size-3.5 shrink-0" />
                  <span className="flex-1 truncate">{f.path}</span>
                  {here.map((p) => <span key={p.clientId} className="size-2 rounded-full" style={{ background: p.color }} title={p.name} />)}
                  <span className="hidden gap-0.5 group-hover:flex">
                    <button title="Imposta come file di avvio" onClick={(e) => { e.stopPropagation(); setEntry(f.path); }}>
                      <Star className={`size-3 ${entry === f.path ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                    {canEdit && <button title="Rinomina" onClick={(e) => { e.stopPropagation(); void renameFile(f); }}><Pencil className="size-3" /></button>}
                    {canEdit && <button title="Elimina" onClick={(e) => { e.stopPropagation(); void deleteFile(f); }}><Trash2 className="size-3 text-red-400" /></button>}
                  </span>
                  {entry === f.path && <Star className="size-3 fill-amber-400 text-amber-400 group-hover:hidden" />}
                </div>
              );
            })}
            {!files.length && <p className="p-3 text-xs text-zinc-500">Nessun file.</p>}
          </div>
        </aside>

        {/* editor + console */}
        <section className="grid min-h-0 grid-rows-[1fr_200px]">
          <div className="min-h-0">
            {active ? (
              provider ? (
                <CodeEditor path={`${ws.id}/${active}`} language={activeLang} onMount={onMount} readOnly={!canEdit} />
              ) : (
                <CodeEditor key={active} path={`${ws.id}/${active}`} language={activeLang} value={contentOf(active)} readOnly />
              )
            ) : (
              <div className="flex h-full items-center justify-center text-zinc-500">Crea un file per iniziare.</div>
            )}
          </div>
          <div className="grid min-h-0 grid-cols-[1fr_2fr] border-t border-zinc-800">
            <div className="flex min-h-0 flex-col border-r border-zinc-800">
              <div className="border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-400">Input (stdin)</div>
              <textarea value={stdin} onChange={(e) => setStdin(e.target.value)} className="flex-1 resize-none bg-zinc-950 p-3 font-mono text-[13px] outline-none" spellCheck={false} />
            </div>
            <OutputPanel result={result} running={running} />
          </div>
        </section>

        {/* pannello laterale */}
        <aside className="flex min-h-0 flex-col border-l border-zinc-800">
          <div className="flex shrink-0 border-b border-zinc-800 text-sm">
            <button onClick={() => setSide('chat')} className={`flex flex-1 items-center justify-center gap-1.5 py-2 ${side === 'chat' ? 'border-b-2 border-indigo-500 text-white' : 'text-zinc-400'}`}><MessageSquare className="size-4" /> Chat</button>
            <button onClick={() => setSide('people')} className={`flex flex-1 items-center justify-center gap-1.5 py-2 ${side === 'people' ? 'border-b-2 border-indigo-500 text-white' : 'text-zinc-400'}`}><Users className="size-4" /> Persone</button>
          </div>
          {side === 'chat'
            ? (myRole ? <ChatPanel workspaceId={ws.id} members={members} /> : <p className="p-4 text-sm text-zinc-500">Solo i membri possono usare la chat.</p>)
            : <PeoplePanel ws={ws} members={members} myRole={myRole} online={onlineUsers} reload={loadMembers} />}
        </aside>
      </div>

      {myRole === 'owner' && (
        <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} ws={ws} onSaved={setWs} onDeleted={() => nav('/workspaces')} />
      )}
    </div>
  );
}

function StatusPill({ status, saving }: { status: Status; saving: boolean }) {
  if (status === 'connecting') return <Badge><Loader2 className="size-3 animate-spin" /> Connessione…</Badge>;
  if (status === 'offline') return <Badge color="red"><WifiOff className="size-3" /> Non connesso</Badge>;
  if (status === 'solo') return <Badge color="yellow">Anteprima</Badge>;
  return <Badge color="green"><Wifi className="size-3" /> {saving ? 'Salvataggio…' : 'Sincronizzato'}</Badge>;
}

/* ---------------------------- Chat ---------------------------- */
function ChatPanel({ workspaceId, members }: { workspaceId: string; members: WorkspaceMember[] }) {
  const { session } = useAuth();
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const names = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m.profiles as Profile | undefined])), [members]);

  useEffect(() => {
    supabase.from('messages').select('*').eq('workspace_id', workspaceId).order('created_at').limit(200).then(({ data }) => setMsgs((data as Message[]) ?? []));
    const ch = supabase
      .channel(`chat:${workspaceId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `workspace_id=eq.${workspaceId}` }, (p) => {
        setMsgs((m) => (m.some((x) => x.id === (p.new as Message).id) ? m : [...m, p.new as Message]));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages', filter: `workspace_id=eq.${workspaceId}` }, (p) => {
        setMsgs((m) => m.filter((x) => x.id !== (p.old as Message).id));
      })
      .subscribe();
    return () => void supabase.removeChannel(ch);
  }, [workspaceId]);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), [msgs]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText('');
    const { data } = await supabase.from('messages').insert({ workspace_id: workspaceId, user_id: session!.user.id, body }).select('*').single();
    if (data) setMsgs((m) => (m.some((x) => x.id === data.id) ? m : [...m, data as Message]));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-3 overflow-auto p-3">
        {msgs.length === 0 && <p className="text-center text-xs text-zinc-500">Nessun messaggio. Saluta i tuoi collaboratori!</p>}
        {msgs.map((m) => {
          const p = names[m.user_id];
          const mine = m.user_id === session!.user.id;
          return (
            <div key={m.id} className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <Avatar name={p?.full_name || p?.username || '?'} size={24} />
              <div className={`max-w-[80%] rounded-lg px-2.5 py-1.5 text-sm ${mine ? 'bg-indigo-600/80' : 'bg-zinc-800'}`}>
                {!mine && <p className="text-[11px] font-semibold text-zinc-400">{p?.username ?? 'utente'}</p>}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className="mt-0.5 text-right text-[10px] text-zinc-400">{new Date(m.created_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-zinc-800 p-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Scrivi un messaggio…" />
        <Button type="submit" size="sm"><Send className="size-4" /></Button>
      </form>
    </div>
  );
}

/* ---------------------------- Persone ---------------------------- */
function PeoplePanel({ ws, members, myRole, online, reload }: {
  ws: Workspace; members: WorkspaceMember[]; myRole?: WorkspaceRole; online: PeerInfo[]; reload: () => Promise<unknown>;
}) {
  const nav = useNavigate();
  const { session } = useAuth();
  const [uname, setUname] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('editor');
  const [error, setError] = useState<string | null>(null);
  const isOwner = myRole === 'owner';
  const link = `${window.location.origin}/join/workspace/${ws.invite_code}`;

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const { error } = await supabase.rpc('invite_to_workspace', { wid: ws.id, uname: uname.trim(), r: role });
    if (error) return setError(errMsg(error));
    setUname('');
    void reload();
  };

  return (
    <div className="flex-1 space-y-4 overflow-auto p-3 text-sm">
      {isOwner && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase text-zinc-500">Invita</p>
          <form onSubmit={invite} className="space-y-2">
            <Input value={uname} onChange={(e) => setUname(e.target.value)} placeholder="username" required />
            <div className="flex gap-2">
              <Select value={role} onChange={(e) => setRole(e.target.value as WorkspaceRole)}>
                <option value="editor">Può modificare</option>
                <option value="viewer">Sola lettura</option>
              </Select>
              <Button type="submit" size="sm"><UserPlus className="size-4" /></Button>
            </div>
          </form>
          <ErrorBox error={error} />
          <div className="rounded-md border border-zinc-800 p-2">
            <p className="mb-1 text-xs text-zinc-500">Oppure condividi il codice</p>
            <div className="flex items-center gap-2">
              <code className="font-mono tracking-widest">{ws.invite_code}</code>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => navigator.clipboard.writeText(link)}><Copy className="size-3.5" /> Link</Button>
            </div>
          </div>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase text-zinc-500">Membri ({members.length})</p>
        {members.map((m) => {
          const on = online.find((o) => o.userId === m.user_id);
          return (
            <div key={m.user_id} className="flex items-center gap-2 py-1">
              <span className="relative">
                <Avatar name={m.profiles?.full_name || m.profiles?.username || '?'} size={26} color={on?.color} />
                {on && <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-zinc-950" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate">{m.profiles?.username}</p>
                {on?.file && <p className="truncate text-[11px] text-zinc-500">su {on.file}</p>}
              </div>
              {isOwner && m.role !== 'owner' ? (
                <>
                  <select
                    value={m.role}
                    onChange={async (e) => { await supabase.from('workspace_members').update({ role: e.target.value }).eq('workspace_id', ws.id).eq('user_id', m.user_id); void reload(); }}
                    className="rounded bg-zinc-800 px-1 py-0.5 text-xs"
                  >
                    <option value="editor">editor</option>
                    <option value="viewer">lettura</option>
                  </select>
                  <button title="Rimuovi" onClick={async () => { await supabase.from('workspace_members').delete().eq('workspace_id', ws.id).eq('user_id', m.user_id); void reload(); }}>
                    <Trash2 className="size-3.5 text-red-400" />
                  </button>
                </>
              ) : (
                <Badge color={m.role === 'owner' ? 'indigo' : 'zinc'}>{m.role === 'owner' ? 'proprietario' : m.role === 'editor' ? 'editor' : 'lettura'}</Badge>
              )}
            </div>
          );
        })}
      </div>
      {myRole && myRole !== 'owner' && (
        <Button size="sm" variant="danger" onClick={async () => {
          if (!confirm('Lasciare il progetto?')) return;
          await supabase.from('workspace_members').delete().eq('workspace_id', ws.id).eq('user_id', session!.user.id);
          nav('/workspaces');
        }}>Lascia il progetto</Button>
      )}
      <p className="text-[11px] text-zinc-600">Creato il {formatDate(ws.created_at)}</p>
    </div>
  );
}

/* ---------------------------- Impostazioni ---------------------------- */
function SettingsModal({ open, onClose, ws, onSaved, onDeleted }: {
  open: boolean; onClose: () => void; ws: Workspace; onSaved: (w: Workspace) => void; onDeleted: () => void;
}) {
  const [name, setName] = useState(ws.name);
  const [description, setDescription] = useState(ws.description ?? '');
  const [language, setLanguage] = useState(ws.language);
  const [isPublic, setIsPublic] = useState(ws.is_public);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabase.from('workspaces').update({ name, description, language, is_public: isPublic }).eq('id', ws.id).select('*').single();
    if (error) return setError(errMsg(error));
    onSaved(data as Workspace);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Impostazioni progetto">
      <form onSubmit={save} className="space-y-4">
        <ErrorBox error={error} />
        <Input value={name} onChange={(e) => setName(e.target.value)} required />
        <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descrizione" />
        <LanguageSelect value={language} onChange={setLanguage} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-indigo-500" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
          Pubblico: chiunque abbia il link può vedere il codice e farne un fork
        </label>
        <div className="flex justify-between">
          <Button type="button" variant="danger" onClick={async () => {
            if (!confirm('Eliminare definitivamente il progetto?')) return;
            await supabase.from('workspaces').delete().eq('id', ws.id);
            onDeleted();
          }}><Trash2 className="size-4" /> Elimina</Button>
          <Button type="submit">Salva</Button>
        </div>
      </form>
    </Modal>
  );
}
