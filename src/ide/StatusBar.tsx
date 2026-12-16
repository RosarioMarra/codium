import { AlertCircle, AlertTriangle, Check, Cloud, HardDrive, Loader2, Radio, Bell, Keyboard } from 'lucide-react';
import { useIde, useWs } from './context';
import { getLanguage, languageFromPath, monacoLanguageFor } from '../lib/languages';
import { useSettings } from '../lib/settings';

export default function StatusBar({ onLive }: { onLive: () => void }) {
  const ide = useIde();
  const active = useWs((s) => s.active);
  const live = useWs((s) => s.live);
  const peers = useWs((s) => s.peers);
  const disk = useWs((s) => s.disk);
  const dirty = useWs((s) => s.dirty);
  const language = useWs((s) => s.language);
  const settings = useSettings();
  const errors = ide.problems.filter((p) => p.severity === 'error').length;
  const warnings = ide.problems.filter((p) => p.severity === 'warning').length;
  const item = 'flex h-full items-center gap-1 px-2 hover:bg-white/10 cursor-pointer whitespace-nowrap';
  const langLabel = active ? languageFromPath(active)?.label ?? monacoLanguageFor(active) : getLanguage(language).label;

  return (
    <footer className="flex h-6 shrink-0 items-stretch bg-ide-accent text-[12px] text-ide-accent-fg" role="status">
      <button className={`${item} ${live ? 'bg-black/15' : ''}`} onClick={onLive} title="Lezione live">
        <Radio className="size-3.5" />
        {live ? `Lezione ${ide.ws.state.lesson ? ide.ws.state.lesson.className : ide.ws.room ?? ''} · ${peers.length} ${peers.length === 1 ? 'persona' : 'persone'}` : 'Locale'}
      </button>
      <button className={item} title={disk === 'none' ? 'Salvato nel browser' : 'Cartella del computer'} onClick={() => ide.exec('file.save')}>
        {disk === 'none' ? <Cloud className="size-3.5" /> : <HardDrive className="size-3.5" />}
        {dirty.size ? `${dirty.size} da salvare` : disk === 'none' ? 'Salvato' : disk === 'ok' ? 'Salvato su disco' : 'Solo browser'}
        {!dirty.size && <Check className="size-3" />}
      </button>
      <button className={item} onClick={() => ide.showPanel('problems')} title="Problemi">
        <AlertCircle className="size-3.5" /> {errors}
        <AlertTriangle className="ml-1 size-3.5" /> {warnings}
      </button>
      {ide.running && (
        <span className={item}>
          <Loader2 className="size-3.5 animate-spin" /> {ide.waitingInput !== null ? 'In attesa di input…' : `In esecuzione: ${ide.runTarget}`}
        </span>
      )}
      <div className="flex-1" />
      {active && (
        <>
          <button className={item} onClick={() => ide.openPalette('line')} title="Vai alla riga">
            Riga {ide.cursor.line}, col {ide.cursor.column}{ide.cursor.selected ? ` (${ide.cursor.selected} selezionati)` : ''}
          </button>
          <span className={item}>Spazi: {settings.tabSize}</span>
          <span className={item}>UTF-8</span>
          <span className={item}>LF</span>
          <span className={item}>{langLabel}</span>
        </>
      )}
      <button className={item} onClick={() => ide.exec('help.shortcuts')} title="Scorciatoie da tastiera"><Keyboard className="size-3.5" /></button>
      <span className={item} title="Notifiche"><Bell className="size-3.5" /></span>
    </footer>
  );
}
