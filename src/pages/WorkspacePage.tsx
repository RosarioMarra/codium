import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import { MonacoBinding } from 'y-monaco';
import * as Y from 'yjs';
import {
  ArrowLeft, Play, FilePlus, FileCode2, Pencil, Trash2, MessageSquare, Users, Send, Copy, Settings, Star, Radio, Upload, Check, GitFork,
} from 'lucide-react';
import { getData, now, uid, update, useData } from '../lib/store';
import { exportWorkspace } from '../lib/share';
import type { ChatMessage, Workspace } from '../lib/types';
import { languageFromPath } from '../lib/languages';
import { runCode, type RunResult } from '../lib/runners';
import { CollabSession, RELAY_URL, type PeerInfo } from '../lib/collab';
import { Avatar, Badge, Button, Empty, Input, Modal, Textarea } from '../components/ui';
import { ExportModal, useDialog } from '../components/dialogs';
import CodeEditor from '../components/CodeEditor';
import OutputPanel from '../components/OutputPanel';
import LanguageSelect from '../components/LanguageSelect';

export default function WorkspacePage() {
  const { workspaceId } = useParams();
  const workspaces = useData((d) => d.workspaces);
  const ws = workspaces.find((w) => w.id === workspaceId);
  if (!ws) return <div className="mx-auto max-w-3xl p-6"><Empty title="Progetto non trovato" /></div>;
  return <WorkspaceIde key={ws.id} ws={ws} />;
}

function WorkspaceIde({ ws }: { ws: Workspace }) {
  const me = useData((d) => d.profile)!;
  const nav = useNavigate();
  const dlg = useDialog();
  const [session, setSession] = useState<CollabSession | null>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [relayOn, setRelayOn] = useState(false);
  const [stdin, setStdin] = useState('');
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [side, setSide] = useState<'chat' | 'people'>('people');
  const [showSettings, setShowSettings] = useState(false);
  const [exportText, setExportText] = useState<string | null>(null);
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const runRef = useRef<() => void>(() => {});
  const entry = ws.entry && paths.includes(ws.entry) ? ws.entry : paths[0] ?? null;

  /* ---------------- sessione collaborativa ---------------- */
  useEffect(() => {
    const s = new CollabSession(ws.id, { id: me.id, name: me.name });
    const stored = getData().workspaces.find((w) => w.id === ws.id)!;
    s.init(stored.yState, stored.files);
    const meta = s.doc.getMap<string>('meta');
    if (!meta.has('name') && stored.files.length) {
      s.doc.transact(() => {
        meta.set('name', stored.name);
        meta.set('language', stored.language);
        meta.set('description', stored.description);
      }, 'load');
    }
    s.connect();
    if (import.meta.env.DEV) (window as unknown as { __codium: CollabSession }).__codium = s;

    const syncPaths = () => {
      const p = s.paths();
      setPaths(p);
      setActive((cur) => (cur && p.includes(cur) ? cur : p.find((x) => x === stored.entry) ?? p[0] ?? null));
    };
    const syncChat = () => setChat(s.chat.toArray());
    s.files.observe(syncPaths);
    s.chat.observe(syncChat);
    syncPaths();
    syncChat();

    // salvataggio nel browser (debounce)
    let timer: ReturnType<typeof setTimeout> | undefined;
    const persist = () => {
      const snap = s.snapshot();
      const m = meta.toJSON() as Record<string, string>;
      update((d) => {
        d.workspaces = d.workspaces.map((w) =>
          w.id === ws.id
            ? {
                ...w, files: snap.files, yState: snap.yState, updatedAt: now(),
                name: m.name ?? w.name, language: m.language ?? w.language, description: m.description ?? w.description,
              }
            : w,
        );
      });
    };
    const onUpdate = (_u: Uint8Array, origin: unknown) => {
      if (origin === 'load') return;
      clearTimeout(timer);
      timer = setTimeout(persist, 700);
    };
    s.doc.on('update', onUpdate);
    const offRelay = s.onRelayStatus(setRelayOn);

    setSession(s);
    return () => {
      clearTimeout(timer);
      s.doc.off('update', onUpdate);
      persist();
      offRelay();
      s.files.unobserve(syncPaths);
      s.chat.unobserve(syncChat);
      s.destroy();
      setSession(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.id]);

  /* ---------------- presenza + colori cursori ---------------- */
  useEffect(() => {
    if (!session) return;
    const style = document.createElement('style');
    document.head.appendChild(style);
    const refresh = () => {
      const p = session.peers();
      setPeers(p);
      style.textContent = p
        .map((x) => {
          const label = x.name.replace(/['\\<>]/g, '');
          return `.yRemoteSelection-${x.clientId}{background-color:${x.color}}.yRemoteSelectionHead-${x.clientId}{border-color:${x.color}}.yRemoteSelectionHead-${x.clientId}::after{content:'${label}';position:absolute;top:-1.3em;left:-2px;font-size:10px;padding:0 4px;border-radius:3px;white-space:nowrap;color:#fff;background:${x.color};pointer-events:none}`;
        })
        .join('\n');
    };
    session.awareness.on('change', refresh);
    refresh();
    return () => {
      session.awareness.off('change', refresh);
      style.remove();
    };
  }, [session]);

  /* ---------------- binding editor <-> Y.Text ---------------- */
  useEffect(() => {
    const editor = editorRef.current;
    if (!session || !editor || !active || !editorReady) return;
    const text = session.text(active);
    const model = editor.getModel();
    if (!text || !model) return;
    const binding = new MonacoBinding(text as Y.Text, model, new Set([editor]), session.awareness);
    session.setActiveFile(active);
    return () => binding.destroy();
  }, [session, active, editorReady, paths]);

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
    setEditorReady(true);
  };

  /* ---------------- azioni ---------------- */
  const run = async () => {
    if (!session || !entry) return;
    const lang = languageFromPath(entry)?.id ?? ws.language;
    const ordered = [entry, ...paths.filter((p) => p !== entry)];
    setRunning(true);
    setResult(await runCode({ language: lang, files: ordered.map((p) => ({ name: p, content: session.text(p)?.toString() ?? '' })), stdin }));
    setRunning(false);
  };
  runRef.current = run;

  const validName = (p: string) => /^[^/\\][^\\]{0,120}$/.test(p) && !p.includes('..');

  const newFile = async () => {
    const path = (await dlg.prompt('Nome del nuovo file (es. utils.py, src/app.js)', '', 'Nuovo file'))?.trim();
    if (!path || !session) return;
    if (!validName(path)) return dlg.alert('Nome file non valido.');
    if (paths.includes(path)) return dlg.alert('Esiste già un file con questo nome.');
    session.addFile(path);
    setActive(path);
  };

  const renameFile = async (from: string) => {
    const to = (await dlg.prompt('Nuovo nome', from, 'Rinomina file'))?.trim();
    if (!to || to === from || !session) return;
    if (!validName(to)) return dlg.alert('Nome file non valido.');
    if (paths.includes(to)) return dlg.alert('Esiste già un file con questo nome.');
    session.renameFile(from, to);
    if (active === from) setActive(to);
    if (ws.entry === from) setEntry(to);
  };

  const deleteFile = async (p: string) => {
    if (!session || !(await dlg.confirm(`Eliminare ${p}?`, { danger: true }))) return;
    session.deleteFile(p);
  };

  const setEntry = (p: string) =>
    update((d) => {
      d.workspaces = d.workspaces.map((w) => (w.id === ws.id ? { ...w, entry: p } : w));
    });

  const fork = () => {
    if (!session) return;
    const id = uid();
    const snap = session.snapshot();
    update((d) => {
      d.workspaces.push({ ...ws, id, name: `${ws.name} (copia)`, files: snap.files, yState: undefined, createdAt: now(), updatedAt: now() });
    });
    nav(`/workspaces/${id}`);
  };

  const onlineUsers = useMemo(() => {
    const m = new Map<string, PeerInfo>();
    for (const p of peers) if (!m.has(p.userId)) m.set(p.userId, p);
    return [...m.values()];
  }, [peers]);
  const others = onlineUsers.filter((u) => u.userId !== me.id || peers.filter((p) => p.userId === me.id).length > 1);

  const activeLang = (active && languageFromPath(active)?.id) || ws.language;

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <Link to="/workspaces" className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800" aria-label="Indietro"><ArrowLeft className="size-4" /></Link>
        <h1 className="font-semibold">{ws.name}</h1>
        <Badge color={others.length ? 'green' : 'zinc'}><Radio className="size-3" /> {others.length ? `Live · ${peers.length} connessi` : 'Solo tu'}</Badge>
        <div className="ml-1 flex -space-x-1.5">
          {onlineUsers.map((p) => (
            <span key={p.userId} title={`${p.name}${p.file ? ` · ${p.file}` : ''}`}><Avatar name={p.name} color={p.color} size={26} /></span>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          {entry && <span className="mr-1 hidden text-xs text-zinc-500 md:inline">Avvio: <code className="text-zinc-300">{entry}</code></span>}
          <Button size="sm" variant="ghost" onClick={fork} title="Crea una copia"><GitFork className="size-3.5" /></Button>
          <Button size="sm" variant="ghost" onClick={() => setExportText(exportWorkspace(ws.id))} title="Esporta progetto"><Upload className="size-3.5" /></Button>
          <Button size="sm" variant="ghost" onClick={() => setShowSettings(true)} title="Impostazioni"><Settings className="size-3.5" /></Button>
          <Button size="sm" variant="success" onClick={run} loading={running} disabled={!paths.length}><Play className="size-3.5" /> Esegui</Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[180px_minmax(0,1fr)] lg:grid-cols-[200px_minmax(0,1fr)_300px]">
        <aside className="flex min-h-0 flex-col border-r border-zinc-800 bg-zinc-950">
          <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            File
            <button onClick={newFile} title="Nuovo file" className="rounded p-1 hover:bg-zinc-800 hover:text-zinc-200"><FilePlus className="size-4" /></button>
          </div>
          <div className="flex-1 overflow-auto">
            {paths.map((p) => {
              const here = peers.filter((x) => x.file === p && x.clientId !== session?.doc.clientID);
              return (
                <div
                  key={p}
                  onClick={() => setActive(p)}
                  className={`group flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-sm ${active === p ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:bg-zinc-900'}`}
                >
                  <FileCode2 className="size-3.5 shrink-0" />
                  <span className="flex-1 truncate">{p}</span>
                  {here.map((x) => <span key={x.clientId} className="size-2 rounded-full" style={{ background: x.color }} title={x.name} />)}
                  <span className="hidden gap-1 group-hover:flex">
                    <button title="Imposta come file di avvio" onClick={(e) => { e.stopPropagation(); setEntry(p); }}>
                      <Star className={`size-3 ${entry === p ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                    <button title="Rinomina" onClick={(e) => { e.stopPropagation(); void renameFile(p); }}><Pencil className="size-3" /></button>
                    <button title="Elimina" onClick={(e) => { e.stopPropagation(); void deleteFile(p); }}><Trash2 className="size-3 text-red-400" /></button>
                  </span>
                  {entry === p && <Star className="size-3 fill-amber-400 text-amber-400 group-hover:hidden" />}
                </div>
              );
            })}
            {!paths.length && (
              <p className="p-3 text-xs text-zinc-500">
                {ws.files.length || ws.yState ? 'Nessun file.' : 'In attesa dei file dagli altri partecipanti… Se sei solo, crea un file.'}
              </p>
            )}
          </div>
        </aside>

        <section className="grid min-h-0 grid-rows-[1fr_200px]">
          <div className="min-h-0">
            {active ? (
              <CodeEditor path={`${ws.id}/${active}`} language={activeLang} onMount={onMount} />
            ) : (
              <div className="flex h-full items-center justify-center text-zinc-500">Crea o seleziona un file.</div>
            )}
          </div>
          <div className="grid min-h-0 grid-cols-[1fr_2fr] border-t border-zinc-800">
            <div className="flex min-h-0 flex-col border-r border-zinc-800">
              <div className="border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-400">Input (stdin)</div>
              <textarea value={stdin} onChange={(e) => setStdin(e.target.value)} className="flex-1 resize-none bg-zinc-950 p-3 font-mono text-[13px] outline-none" spellCheck={false} aria-label="Input del programma" />
            </div>
            <OutputPanel result={result} running={running} />
          </div>
        </section>

        <aside className="hidden min-h-0 flex-col border-l border-zinc-800 lg:flex">
          <div className="flex shrink-0 border-b border-zinc-800 text-sm">
            <button onClick={() => setSide('people')} className={`flex flex-1 items-center justify-center gap-1.5 py-2 ${side === 'people' ? 'border-b-2 border-indigo-500 text-white' : 'text-zinc-400'}`}><Users className="size-4" /> Sessione</button>
            <button onClick={() => setSide('chat')} className={`flex flex-1 items-center justify-center gap-1.5 py-2 ${side === 'chat' ? 'border-b-2 border-indigo-500 text-white' : 'text-zinc-400'}`}>
              <MessageSquare className="size-4" /> Chat {chat.length > 0 && <span className="text-xs text-zinc-500">({chat.length})</span>}
            </button>
          </div>
          {side === 'chat'
            ? <ChatPanel messages={chat} onSend={(body) => session?.sendChat({ id: uid(), userId: me.id, name: me.name, body, at: now() })} />
            : <SessionPanel code={ws.id} online={onlineUsers} relayOn={relayOn} />}
        </aside>
      </div>

      <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} ws={ws} session={session} onDeleted={() => nav('/workspaces')} />
      {exportText !== null && (
        <ExportModal
          open
          onClose={() => setExportText(null)}
          title="Esporta progetto"
          description="Chi riceve questo pacchetto può importarlo da Progetti → Importa e ottiene una copia indipendente."
          text={exportText}
          filename={`${ws.name.replace(/\W+/g, '_')}.json`}
        />
      )}
    </div>
  );
}

/* ---------------------------- Sessione live ---------------------------- */
function SessionPanel({ code, online, relayOn }: { code: string; online: PeerInfo[]; relayOn: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* copia manuale */
    }
  };
  return (
    <div className="flex-1 space-y-4 overflow-auto p-3 text-sm">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase text-zinc-500">Codice sessione</p>
        <div className="flex items-center gap-2 rounded-md border border-zinc-800 p-2">
          <code className="flex-1 truncate font-mono text-xs" title={code}>{code}</code>
          <Button size="sm" variant="ghost" onClick={copy}>{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}</Button>
        </div>
        <p className="text-xs text-zinc-500">Chi inserisce questo codice in Progetti → Entra in una sessione modifica i file insieme a te, con cursori e chat in tempo reale.</p>
      </div>
      <div className="space-y-1.5 rounded-md border border-zinc-800 p-2 text-xs">
        <p className="flex items-center gap-2"><span className="size-2 rounded-full bg-emerald-500" /> Altre schede di questo browser: attivo</p>
        <p className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${relayOn ? 'bg-emerald-500' : 'bg-zinc-600'}`} />
          Altri dispositivi: {RELAY_URL ? (relayOn ? 'connesso al relay' : 'relay non raggiungibile') : 'serve un relay (vedi README)'}
        </p>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase text-zinc-500">Connessi ({online.length})</p>
        {online.map((p) => (
          <div key={p.userId} className="flex items-center gap-2 py-1">
            <Avatar name={p.name} size={26} color={p.color} />
            <div className="min-w-0 flex-1">
              <p className="truncate">{p.name}</p>
              {p.file && <p className="truncate text-[11px] text-zinc-500">su {p.file}</p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------- Chat ---------------------------- */
function ChatPanel({ messages, onSend }: { messages: ChatMessage[]; onSend: (body: string) => void }) {
  const me = useData((d) => d.profile)!;
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim().slice(0, 2000);
    if (!body) return;
    onSend(body);
    setText('');
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-3 overflow-auto p-3">
        {messages.length === 0 && <p className="text-center text-xs text-zinc-500">Nessun messaggio. La chat è condivisa con chi partecipa alla sessione.</p>}
        {messages.map((m) => {
          const mine = m.userId === me.id;
          return (
            <div key={m.id} className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <Avatar name={m.name} size={24} />
              <div className={`max-w-[80%] rounded-lg px-2.5 py-1.5 text-sm ${mine ? 'bg-indigo-600/80' : 'bg-zinc-800'}`}>
                {!mine && <p className="text-[11px] font-semibold text-zinc-400">{m.name}</p>}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className="mt-0.5 text-right text-[10px] text-zinc-400">{new Date(m.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-zinc-800 p-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Scrivi un messaggio…" aria-label="Messaggio" />
        <Button type="submit" size="sm" aria-label="Invia"><Send className="size-4" /></Button>
      </form>
    </div>
  );
}

/* ---------------------------- Impostazioni ---------------------------- */
function SettingsModal({ open, onClose, ws, session, onDeleted }: {
  open: boolean; onClose: () => void; ws: Workspace; session: CollabSession | null; onDeleted: () => void;
}) {
  const dlg = useDialog();
  const [name, setName] = useState(ws.name);
  const [description, setDescription] = useState(ws.description);
  const [language, setLanguage] = useState(ws.language);
  useEffect(() => {
    if (open) {
      setName(ws.name);
      setDescription(ws.description);
      setLanguage(ws.language);
    }
  }, [open, ws.name, ws.description, ws.language]);

  const save = (e: FormEvent) => {
    e.preventDefault();
    // nome e linguaggio sono condivisi con la sessione live
    const meta = session?.doc.getMap<string>('meta');
    session?.doc.transact(() => {
      meta?.set('name', name.trim());
      meta?.set('language', language);
      meta?.set('description', description);
    });
    update((d) => {
      d.workspaces = d.workspaces.map((w) => (w.id === ws.id ? { ...w, name: name.trim(), description, language, updatedAt: now() } : w));
    });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Impostazioni progetto">
      <form onSubmit={save} className="space-y-4">
        <Input value={name} onChange={(e) => setName(e.target.value)} required aria-label="Nome" />
        <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descrizione" />
        <LanguageSelect value={language} onChange={setLanguage} />
        <div className="flex justify-between">
          <Button type="button" variant="danger" onClick={async () => {
            if (!(await dlg.confirm('Eliminare il progetto da questo browser?', { danger: true }))) return;
            update((d) => {
              d.workspaces = d.workspaces.filter((w) => w.id !== ws.id);
            });
            onDeleted();
          }}><Trash2 className="size-4" /> Elimina</Button>
          <Button type="submit" disabled={!name.trim()}>Salva</Button>
        </div>
      </form>
    </Modal>
  );
}
