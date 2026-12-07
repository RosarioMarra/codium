import { Play, Square, Cpu, Globe, Info, Package } from 'lucide-react';
import { useIde, useWs } from './context';
import { Button, Field, Select, Textarea, Toggle } from '../components/ui';
import { isRunnable, runKindFor, languageFromPath } from '../lib/languages';
import { pythonInteractive, remoteConfigured } from '../lib/runners';

export default function RunView() {
  const ide = useIde();
  const { ws } = ide;
  const paths = useWs((s) => s.paths);
  const entry = useWs((s) => s.entry);
  const runnable = paths.filter((p) => isRunnable(p) && runKindFor(p) !== 'markdown');
  const target = ide.runTarget;
  const kind = target ? runKindFor(target) : 'none';
  const lang = target ? languageFromPath(target) : undefined;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center px-4 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Esegui</div>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-4 pb-6">
        {ide.running ? (
          <Button variant="danger" className="w-full" onClick={ide.stop}><Square className="size-3.5 fill-current" /> Interrompi</Button>
        ) : (
          <Button className="w-full" onClick={() => ide.run()} disabled={!target}><Play className="size-4 fill-current" /> Esegui {target?.split('/').pop() ?? ''}</Button>
        )}
        <Field label="File principale" hint="Ctrl+Invio esegue il file aperto se è eseguibile, altrimenti questo.">
          <Select value={entry ?? ''} onChange={(e) => ws.setEntry(e.target.value || null)}>
            <option value="">— nessuno —</option>
            {runnable.map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
        </Field>

        {target && (
          <div className="rounded-lg border border-ide-border bg-ide-raised p-3 text-xs text-ide-muted">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-ide-fg">
              {kind === 'web' ? <Globe className="size-3.5" /> : <Cpu className="size-3.5" />}
              {lang?.label ?? kind}
            </div>
            {kind === 'python' && <p>Python 3.13 nel browser (Pyodide). {pythonInteractive ? 'input() è interattivo: rispondi nel terminale.' : 'Questo browser non supporta input() interattivo: usa l’input predefinito qui sotto.'}</p>}
            {kind === 'python' && <p className="mt-1 flex gap-1"><Package className="mt-0.5 size-3 shrink-0" /> I pacchetti come numpy e pandas vengono scaricati automaticamente quando li importi.</p>}
            {(kind === 'javascript' || kind === 'typescript') && <p>Eseguito in un worker isolato. Usa <code>await input('domanda')</code> per leggere dal terminale; console.table mostra tabelle.</p>}
            {kind === 'sql' && <p>SQLite nel browser: ogni SELECT diventa una tabella. Dalla Console puoi interrogare il database dopo l’esecuzione.</p>}
            {kind === 'web' && <p>Si apre l’anteprima live accanto all’editor; i messaggi di console.log compaiono nel terminale.</p>}
            {kind === 'remote' && <p>{remoteConfigured ? 'Compilato ed eseguito sul server di esecuzione configurato.' : 'Per compilare ed eseguire serve un server Piston (vedi README). Puoi comunque scrivere il codice con evidenziazione e suggerimenti.'}</p>}
          </div>
        )}

        {kind !== 'web' && (
          <>
            {kind !== 'remote' && kind !== 'sql' && (
              <Toggle label="Input interattivo" hint="Il programma si ferma e attende la tua risposta nel terminale." checked={ide.interactive} onChange={ide.setInteractive} />
            )}
            <Field label="Input predefinito (stdin)" hint={kind === 'remote' ? 'Righe passate al programma all’avvio.' : 'Usato per primo, riga per riga, prima di chiedere nel terminale.'}>
              <Textarea rows={5} value={ide.stdin} onChange={(e) => ide.setStdin(e.target.value)} className="font-mono text-xs" placeholder={'una riga\nper ogni input'} />
            </Field>
          </>
        )}
        <p className="flex gap-1.5 text-[11px] text-ide-dim"><Info className="mt-0.5 size-3 shrink-0" /> Tutto gira sul tuo computer, dentro il browser: niente viene inviato a server esterni{remoteConfigured ? ' (tranne i linguaggi compilati)' : ''}.</p>
      </div>
    </div>
  );
}
