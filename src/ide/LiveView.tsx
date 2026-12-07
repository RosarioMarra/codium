import { useEffect, useRef, useState } from 'react';
import { Copy, Radio, Send, Users, FileText } from 'lucide-react';
import { useIde, useWs } from './context';
import { Avatar, Button, Input } from '../components/ui';
import { RELAY_URL } from '../lib/collab';
import { setSettings, useSettings } from '../lib/settings';
import { toast } from '../lib/toast';

export default function LiveView() {
  const { ws } = useIde();
  const live = useWs((s) => s.live);
  const peers = useWs((s) => s.peers);
  const chat = useWs((s) => s.chat);
  const settings = useSettings();
  const [msg, setMsg] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const link = `${location.origin}${location.pathname}#/live/${ws.room}`;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.length]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center px-4 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Sessione live</div>
      <div className="space-y-3 px-4 pb-3">
        <Input
          value={settings.userName}
          onChange={(e) => { setSettings({ userName: e.target.value }); ws.setUserName(e.target.value || 'Ospite'); }}
          placeholder="Il tuo nome"
          aria-label="Il tuo nome"
        />
        {!live ? (
          <>
            <p className="text-xs text-ide-muted">Modifica lo stesso progetto in tempo reale con altre persone: cursori, file e chat condivisi.</p>
            <Button className="w-full" onClick={() => { ws.startLive(); toast('Sessione live avviata', 'ok'); }}><Radio className="size-4" /> Avvia sessione live</Button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 text-xs font-medium text-ide-ok"><span className="size-2 animate-pulse rounded-full bg-ide-ok" /> Sessione attiva</div>
            <div className="flex gap-1">
              <Input readOnly value={link} onFocus={(e) => e.target.select()} className="font-mono text-[11px]" aria-label="Link della sessione" />
              <Button variant="secondary" size="sm" className="h-auto" onClick={() => { void navigator.clipboard.writeText(link); toast('Link copiato', 'ok'); }} title="Copia link"><Copy className="size-3.5" /></Button>
            </div>
          </>
        )}
        <p className="text-[11px] text-ide-dim">
          {RELAY_URL ? 'Sincronizzazione tra dispositivi tramite il relay configurato.' : 'Senza server: la sessione funziona tra schede e finestre di questo browser. Per collegare altri computer configura un relay (VITE_COLLAB_WS_URL, vedi README).'}
        </p>
      </div>
      {live && (
        <>
          <div className="border-t border-ide-border px-4 py-2">
            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ide-muted"><Users className="size-3.5" /> Partecipanti · {peers.length}</div>
            <div className="space-y-1">
              {peers.map((p) => (
                <button key={p.clientId} onClick={() => p.file && ws.open(p.file)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-[13px] hover:bg-ide-hover">
                  <Avatar name={p.name} color={p.color} size={20} />
                  <span className="truncate">{p.name}{p.clientId === ws.myClientId ? ' (tu)' : ''}</span>
                  {p.file && <span className="ml-auto flex items-center gap-1 truncate text-[11px] text-ide-dim"><FileText className="size-3" />{p.file.split('/').pop()}</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col border-t border-ide-border">
            <div className="px-4 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Chat</div>
            <div className="min-h-0 flex-1 space-y-2 overflow-auto px-4 py-2">
              {!chat.length && <p className="text-xs text-ide-dim">Nessun messaggio.</p>}
              {chat.map((m) => (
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
    </div>
  );
}
