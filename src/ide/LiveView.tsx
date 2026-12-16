import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { Copy, Send, Users, FileText, Maximize2, Eye, Pencil, Wifi, WifiOff, Crosshair, Save, Square, RefreshCw, GraduationCap } from 'lucide-react';
import { useIde, useWs } from './context';
import { Avatar, Button, Input, Modal, Toggle } from '../components/ui';
import { getAula, liveLink, publicBase } from '../lib/aula';
import { setSettings, useSettings } from '../lib/settings';
import { duplicateProject } from '../lib/projects';
import { toast } from '../lib/toast';
import { useAuth } from '../lib/auth';
import { addMaterial, createLesson, teacherClassesQuery, useQuery, type ClassRoom } from '../lib/school';
import { useDialog } from '../components/dialogs';
import { School, BookOpen, Link as LinkIcon } from 'lucide-react';

function useQr(text: string | null, size = 220) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return setUrl(null);
    void QRCode.toDataURL(text, { width: size, margin: 1 }).then(setUrl);
  }, [text, size]);
  return url;
}

export default function LiveView() {
  const { ws } = useIde();
  const navigate = useNavigate();
  const st = useWs((s) => s);
  const settings = useSettings();
  const [msg, setMsg] = useState('');
  const [present, setPresent] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const aula = getAula();
  const link = st.room ? liveLink(st.room) : null;
  const qr = useQr(link);
  const bigQr = useQr(present ? link : null, 420);
  const guest = ws.isGuest;
  const { profile, isTeacher } = useAuth();
  const dialog = useDialog();
  const [lastLesson, setLastLesson] = useState<{ classId: string; className: string } | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [st.chat.length]);

  const copy = (t: string, what: string) => {
    void navigator.clipboard.writeText(t).then(() => toast(`${what} copiato`, 'ok'), () => toast(t));
  };

  const saveCopy = async () => {
    await ws.saveAll({ silent: true });
    const id = await duplicateProject(ws.id);
    if (id) {
      toast('Copia salvata tra i tuoi progetti', 'ok');
      if (st.ended) navigate(`/p/${id}`);
    }
  };

  const endLesson = () => {
    const l = ws.stopLive();
    if (l) {
      setLastLesson({ classId: l.classId, className: l.className });
      toast('Lezione terminata: gli studenti conservano il codice', 'ok');
    }
  };

  const publish = async (classId: string, className: string) => {
    const title = await dialog.prompt(`Titolo del materiale per “${className}”:`, st.name, 'Pubblica nei materiali');
    if (!title) return;
    try {
      await ws.saveAll({ silent: true });
      await addMaterial(classId, { title, description: '', kind: 'lezione', language: st.language, entry: st.entry, files: ws.files() });
      toast('Pubblicato nei materiali della classe', 'ok');
      setLastLesson(null);
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const relayBadge = st.live && st.lesson ? (
    <div className={`flex items-center gap-1.5 text-xs font-medium ${st.relay === 'connected' ? 'text-ide-ok' : 'text-ide-err'}`}>
      {st.relay === 'connected' ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
      {st.relay === 'connected' ? 'Collegato online' : 'Connessione assente: nuovo tentativo…'}
    </div>
  ) : st.live && (
    <div className={`flex items-center gap-1.5 text-xs font-medium ${st.relay === 'connected' ? 'text-ide-ok' : st.relay === 'none' ? 'text-ide-warn' : 'text-ide-err'}`}>
      {st.relay === 'connected' ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
      {st.relay === 'connected' ? 'Collegato alla rete dell’aula' : st.relay === 'none' ? 'Solo schede di questo browser' : st.relay === 'connecting' ? 'Collegamento…' : 'Disconnesso: nuovo tentativo in corso…'}
    </div>
  );

  const others = st.peers.filter((p) => p.clientId !== ws.myClientId);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1.5 px-4 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">
        <GraduationCap className="size-4" /> Lezione live
      </div>
      <div className="space-y-3 overflow-auto px-4 pb-3">
        <Input
          value={settings.userName}
          onChange={(e) => { setSettings({ userName: e.target.value }); ws.setUserName(e.target.value || 'Ospite'); }}
          placeholder={guest ? 'Il tuo nome' : 'Il tuo nome (es. Prof. Rossi)'}
          aria-label="Il tuo nome"
        />

        {!guest && !st.live && lastLesson && (
          <div className="rounded-lg border border-ide-accent/40 bg-ide-accent/10 p-2.5 text-xs">
            <p className="mb-2">Vuoi lasciare questo codice agli studenti di <b>{lastLesson.className}</b> come materiale?</p>
            <div className="flex gap-1.5">
              <Button size="sm" onClick={() => void publish(lastLesson.classId, lastLesson.className)}><BookOpen className="size-3.5" /> Pubblica</Button>
              <Button size="sm" variant="ghost" onClick={() => setLastLesson(null)}>No, grazie</Button>
            </div>
          </div>
        )}

        {!guest && !st.live && isTeacher && profile && <ClassShare onPublish={(c) => void publish(c.id, c.name)} />}

        {!guest && !st.live && (
          <>
            {isTeacher && <div className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Oppure in aula, senza account</div>}
            <p className="text-xs text-ide-muted">Gli studenti entrano con un codice e vedono il codice che scrivi in tempo reale sul loro PC.</p>
            <div className="space-y-1.5">
              <ModeOption active={st.mode === 'view'} onClick={() => ws.setMode('view')} icon={<Eye className="size-4" />} title="Solo visione" text="Gli studenti seguono, solo tu scrivi" />
              <ModeOption active={st.mode === 'edit'} onClick={() => ws.setMode('edit')} icon={<Pencil className="size-4" />} title="Tutti scrivono" text="Codice condiviso, come un documento" />
            </div>
            <Button className="w-full" onClick={() => { ws.startLive(); toast('Lezione avviata', 'ok'); }}><GraduationCap className="size-4" /> Avvia lezione</Button>
            {!aula.aula && (
              <div className="rounded-md border border-ide-warn/40 bg-ide-warn/10 p-2.5 text-[11px] leading-relaxed text-ide-fg">
                Per collegare i PC degli studenti avvia Codium dal tuo computer con <code className="rounded bg-ide-raised px-1">npm run aula</code> e
                apri l’indirizzo che compare. Da qui la lezione funziona solo tra schede di questo browser.
              </div>
            )}
            {st.room && (
              <button className="flex items-center gap-1 text-[11px] text-ide-dim hover:text-ide-fg" onClick={() => ws.newRoom()}>
                <RefreshCw className="size-3" /> Usa un nuovo codice (attuale: {st.room})
              </button>
            )}
          </>
        )}

        {!guest && st.live && st.lesson && (
          <>
            <div className="rounded-xl border border-ide-border bg-ide-raised p-3">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-ide-muted"><School className="size-3.5" /> Lezione in corso</div>
              <div className="text-lg font-semibold">{st.lesson.className}</div>
              <p className="mt-1 text-[11px] text-ide-muted">Gli studenti della classe vedono la lezione nella loro area personale e possono entrare con un clic.</p>
              <Button size="sm" variant="secondary" className="mt-2" onClick={() => copy(`${location.origin}${location.pathname}#/lezione/${st.lesson!.classId}/${st.lesson!.sessionId}`, 'Link')}><LinkIcon className="size-3.5" /> Copia link per la classe</Button>
            </div>
            {relayBadge}
            <div className="flex rounded-md border border-ide-border p-0.5 text-xs">
              <button onClick={() => ws.setMode('view')} className={`flex flex-1 items-center justify-center gap-1 rounded py-1 ${st.mode === 'view' ? 'bg-ide-accent text-ide-accent-fg' : 'text-ide-muted'}`}><Eye className="size-3.5" /> Solo visione</button>
              <button onClick={() => ws.setMode('edit')} className={`flex flex-1 items-center justify-center gap-1 rounded py-1 ${st.mode === 'edit' ? 'bg-ide-accent text-ide-accent-fg' : 'text-ide-muted'}`}><Pencil className="size-3.5" /> Tutti scrivono</button>
            </div>
            <Button variant="secondary" size="sm" className="w-full" onClick={endLesson}><Square className="size-3 fill-current" /> Termina lezione</Button>
          </>
        )}

        {!guest && st.live && !st.lesson && link && (
          <>
            <div className="rounded-xl border border-ide-border bg-ide-raised p-3 text-center">
              <div className="text-[11px] uppercase tracking-wider text-ide-muted">Codice della lezione</div>
              <button className="font-mono text-4xl font-bold tracking-[0.18em] text-ide-accent" title="Copia codice" onClick={() => copy(st.room!, 'Codice')}>{st.room}</button>
              {qr && <img src={qr} alt="QR code per entrare nella lezione" className="mx-auto mt-2 w-40 rounded bg-white p-1" />}
              <div className="mt-2 break-all font-mono text-[11px] text-ide-muted">{publicBase().replace(/#.*$/, '')}</div>
              <div className="mt-2 flex justify-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => copy(link, 'Link')}><Copy className="size-3.5" /> Link</Button>
                <Button size="sm" variant="secondary" onClick={() => setPresent(true)}><Maximize2 className="size-3.5" /> Proietta</Button>
              </div>
            </div>
            {relayBadge}
            <div className="flex rounded-md border border-ide-border p-0.5 text-xs">
              <button onClick={() => ws.setMode('view')} className={`flex flex-1 items-center justify-center gap-1 rounded py-1 ${st.mode === 'view' ? 'bg-ide-accent text-ide-accent-fg' : 'text-ide-muted'}`}><Eye className="size-3.5" /> Solo visione</button>
              <button onClick={() => ws.setMode('edit')} className={`flex flex-1 items-center justify-center gap-1 rounded py-1 ${st.mode === 'edit' ? 'bg-ide-accent text-ide-accent-fg' : 'text-ide-muted'}`}><Pencil className="size-3.5" /> Tutti scrivono</button>
            </div>
            <Button variant="secondary" size="sm" className="w-full" onClick={() => ws.stopLive()}><Square className="size-3 fill-current" /> Termina lezione</Button>
          </>
        )}

        {guest && (
          <>
            <div className="rounded-xl border border-ide-border bg-ide-raised p-3">
              <div className="text-[11px] uppercase tracking-wider text-ide-muted">Lezione</div>
              {st.lesson ? <div className="text-lg font-semibold">{st.lesson.className}</div> : <div className="font-mono text-2xl font-bold tracking-[0.15em]">{st.room}</div>}
              {st.hostName && <div className="text-xs text-ide-muted">con {st.hostName}</div>}
              <div className="mt-2 flex items-center gap-1.5 text-xs">
                {st.ended ? <span className="text-ide-warn">Lezione terminata</span> : st.mode === 'view' ? <><Eye className="size-3.5 text-ide-accent" /> Solo visione: il docente scrive</> : <><Pencil className="size-3.5 text-ide-ok" /> Puoi scrivere anche tu</>}
              </div>
            </div>
            {relayBadge}
            {!st.ended && <Toggle label="Segui il docente" hint="Apre il file e mostra la riga su cui sta scrivendo" checked={st.follow} onChange={(v) => ws.setFollow(v)} />}
            <Button variant={st.ended ? 'primary' : 'secondary'} size="sm" className="w-full" onClick={() => void saveCopy()}><Save className="size-3.5" /> Salva una copia nei miei progetti</Button>
          </>
        )}
      </div>

      {st.live && (
        <>
          <div className="border-t border-ide-border px-4 py-2">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ide-muted"><Users className="size-3.5" /> Presenti · {st.peers.length}</div>
            <div className="max-h-48 space-y-0.5 overflow-auto">
              {st.peers.map((p) => (
                <button key={p.clientId} onClick={() => p.file && ws.open(p.file, { line: p.line })} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-[13px] hover:bg-ide-hover">
                  <Avatar name={p.name} color={p.color} size={20} />
                  <span className="truncate">{p.name}{p.clientId === ws.myClientId ? ' (tu)' : p.clientId === st.hostId ? ' · docente' : ''}</span>
                  {p.file && <span className="ml-auto flex items-center gap-1 truncate text-[11px] text-ide-dim">{p.clientId === st.hostId && guest ? <Crosshair className="size-3" /> : <FileText className="size-3" />}{p.file.split('/').pop()}{p.line ? `:${p.line}` : ''}</span>}
                </button>
              ))}
              {!others.length && <p className="text-xs text-ide-dim">{guest ? 'In attesa del docente…' : 'Nessuno studente collegato per ora.'}</p>}
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col border-t border-ide-border">
            <div className="px-4 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Chat</div>
            <div className="min-h-0 flex-1 space-y-2 overflow-auto px-4 py-2">
              {!st.chat.length && <p className="text-xs text-ide-dim">Nessun messaggio.</p>}
              {st.chat.map((m) => (
                <div key={m.id} className="text-[13px]">
                  <span className="font-semibold" style={{ color: m.color }}>{m.name}</span>{' '}
                  <span className="text-[10px] text-ide-dim">{new Date(m.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</span>
                  <p className="whitespace-pre-wrap break-words text-ide-fg">{m.text}</p>
                </div>
              ))}
              <div ref={endRef} />
            </div>
            <form className="flex gap-1 border-t border-ide-border p-2" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) { ws.sendChat(msg.trim()); setMsg(''); } }}>
              <Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Scrivi un messaggio…" aria-label="Messaggio" />
              <Button size="sm" className="h-auto" type="submit" title="Invia"><Send className="size-3.5" /></Button>
            </form>
          </div>
        </>
      )}

      <Modal open={present} onClose={() => setPresent(false)} title="Entra nella lezione" wide>
        <div className="flex flex-col items-center gap-6 py-4 sm:flex-row sm:justify-center">
          {bigQr && <img src={bigQr} alt="QR code" className="w-72 rounded-lg bg-white p-2" />}
          <div className="space-y-4 text-center sm:text-left">
            <div>
              <div className="text-sm text-ide-muted">1. Apri nel browser</div>
              <div className="break-all font-mono text-2xl font-semibold">{publicBase().replace(/#.*$/, '').replace(/^https?:\/\//, '')}</div>
            </div>
            <div>
              <div className="text-sm text-ide-muted">2. Inserisci il codice</div>
              <div className="font-mono text-7xl font-bold tracking-[0.15em] text-ide-accent">{st.room}</div>
            </div>
            <div className="text-sm text-ide-muted">{others.length} {others.length === 1 ? 'studente collegato' : 'studenti collegati'}</div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ModeOption({ active, onClick, icon, title, text }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; text: string }) {
  return (
    <button onClick={onClick} className={`flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left ${active ? 'border-ide-accent bg-ide-accent/10' : 'border-ide-border hover:bg-ide-hover'}`}>
      <span className={active ? 'text-ide-accent' : 'text-ide-muted'}>{icon}</span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-[11px] text-ide-dim">{text}</span>
      </span>
    </button>
  );
}

/** Il docente condivide il progetto aperto con una delle sue classi. */
function ClassShare({ onPublish }: { onPublish: (c: ClassRoom) => void }) {
  const { ws } = useIde();
  const st = useWs((s) => s);
  const { profile } = useAuth();
  const classes = useQuery<ClassRoom>(profile ? teacherClassesQuery(profile.uid) : null, [profile?.uid]);
  const list = classes.data.filter((c) => !c.archived).sort((a, b) => a.name.localeCompare(b.name));
  const [cid, setCid] = useState('');
  const [busy, setBusy] = useState(false);
  const cls = list.find((c) => c.id === cid) ?? list[0];

  const start = async () => {
    if (!cls) return;
    setBusy(true);
    try {
      await ws.saveAll({ silent: true });
      const sid = await createLesson(cls, { title: st.name, language: st.language, mode: st.mode });
      ws.startLive({ classId: cls.id, sessionId: sid, className: cls.name });
      toast(`Lezione avviata con ${cls.name}`, 'ok');
    } catch (e) {
      toast(`Impossibile avviare la lezione: ${(e as Error).message}`, 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-ide-accent/30 bg-ide-accent/5 p-3">
      <div className="flex items-center gap-1.5 text-sm font-semibold"><School className="size-4 text-ide-accent" /> Condividi con una classe</div>
      {classes.loading ? <p className="text-xs text-ide-dim">Caricamento classi…</p> : !list.length ? (
        <p className="text-xs text-ide-muted">Non hai ancora classi. Creale dalla tua <a href="#/dashboard" className="text-ide-accent underline">area docente</a>.</p>
      ) : (
        <>
          <select value={cls?.id ?? ''} onChange={(e) => setCid(e.target.value)} aria-label="Classe" className="w-full rounded-md border border-ide-border bg-ide-input px-2 py-1.5 text-sm">
            {list.map((c) => <option key={c.id} value={c.id}>{c.name}{c.section ? ` · ${c.section}` : ''}</option>)}
          </select>
          <div className="space-y-1.5">
            <ModeOption active={st.mode === 'view'} onClick={() => ws.setMode('view')} icon={<Eye className="size-4" />} title="Solo visione" text="Gli studenti guardano in tempo reale" />
            <ModeOption active={st.mode === 'edit'} onClick={() => ws.setMode('edit')} icon={<Pencil className="size-4" />} title="Interazione" text="Gli studenti possono scrivere con te" />
          </div>
          <Button className="w-full" loading={busy} onClick={() => void start()}><GraduationCap className="size-4" /> Avvia lezione con la classe</Button>
          <button className="flex items-center gap-1 text-[11px] text-ide-dim hover:text-ide-fg" onClick={() => cls && onPublish(cls)}><BookOpen className="size-3" /> Pubblica come materiale senza lezione</button>
        </>
      )}
    </div>
  );
}
