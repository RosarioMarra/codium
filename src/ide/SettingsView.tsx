import { Field, Input, Kbd, Select, Toggle, Button } from '../components/ui';
import { DEFAULT_SETTINGS, setSettings, THEMES, useSettings, type ThemeId } from '../lib/settings';

export const SHORTCUTS: [string, string][] = [
  ['Ctrl+P', 'Vai al file'],
  ['Ctrl+Shift+P / F1', 'Tavolozza comandi'],
  ['Ctrl+Invio / F5', 'Esegui'],
  ['Shift+F5', 'Interrompi'],
  ['Ctrl+S', 'Salva'],
  ['Shift+Alt+F', 'Formatta documento'],
  ['Ctrl+B', 'Mostra/nascondi barra laterale'],
  ['Ctrl+J', 'Mostra/nascondi pannello'],
  ['Ctrl+Shift+E', 'Esplora risorse'],
  ['Ctrl+Shift+F', 'Cerca nei file'],
  ['Ctrl+Shift+V', 'Anteprima'],
  ['Ctrl+G', 'Vai alla riga'],
  ['Alt+N', 'Nuovo file'],
  ['Alt+W', 'Chiudi scheda'],
  ['Alt+Z', 'A capo automatico'],
  ['Ctrl+/', 'Commenta riga'],
  ['Alt+↑ / Alt+↓', 'Sposta riga'],
  ['Ctrl+D', 'Seleziona occorrenza successiva'],
  ['Ctrl+F / Ctrl+H', 'Trova / sostituisci nel file'],
  ['F2', 'Rinomina simbolo'],
  ['F12', 'Vai alla definizione'],
];

export default function SettingsView() {
  const s = useSettings();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center px-4 text-[11px] font-semibold uppercase tracking-wider text-ide-muted">Impostazioni</div>
      <div className="min-h-0 flex-1 space-y-5 overflow-auto px-4 pb-8">
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-ide-fg">Aspetto</h3>
          <Field label="Tema">
            <Select value={s.theme} onChange={(e) => setSettings({ theme: e.target.value as ThemeId })}>
              {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </Select>
          </Field>
          <Field label={`Dimensione carattere: ${s.fontSize}px`}>
            <input type="range" min={10} max={28} value={s.fontSize} onChange={(e) => setSettings({ fontSize: Number(e.target.value) })} className="w-full accent-[var(--ide-accent)]" />
          </Field>
          <Field label="Carattere dell'editor">
            <Input value={s.fontFamily} onChange={(e) => setSettings({ fontFamily: e.target.value })} />
          </Field>
          <Toggle label="Legature dei caratteri" checked={s.ligatures} onChange={(v) => setSettings({ ligatures: v })} />
        </section>
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-ide-fg">Editor</h3>
          <Field label="Spazi per tabulazione">
            <Select value={s.tabSize} onChange={(e) => setSettings({ tabSize: Number(e.target.value) })}>
              {[2, 4, 8].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
          <Toggle label="A capo automatico" checked={s.wordWrap} onChange={(v) => setSettings({ wordWrap: v })} />
          <Toggle label="Minimappa" checked={s.minimap} onChange={(v) => setSettings({ minimap: v })} />
          <Toggle label="Numeri di riga" checked={s.lineNumbers} onChange={(v) => setSettings({ lineNumbers: v })} />
          <Toggle label="Intestazioni fisse (sticky scroll)" hint="Mostra la funzione o classe corrente in alto" checked={s.stickyScroll} onChange={(v) => setSettings({ stickyScroll: v })} />
          <Toggle label="Parentesi colorate" checked={s.bracketColors} onChange={(v) => setSettings({ bracketColors: v })} />
          <Toggle label="Mostra spazi" checked={s.renderWhitespace} onChange={(v) => setSettings({ renderWhitespace: v })} />
        </section>
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-ide-fg">File ed esecuzione</h3>
          <Toggle label="Salvataggio automatico" hint="Nel browser o nella cartella del computer" checked={s.autoSave} onChange={(v) => setSettings({ autoSave: v })} />
          <Toggle label="Formatta al salvataggio" hint="Con Prettier: JS, TS, HTML, CSS, JSON, Markdown" checked={s.formatOnSave} onChange={(v) => setSettings({ formatOnSave: v })} />
          <Toggle label="Aggiorna l'anteprima mentre scrivi" checked={s.previewAutoRefresh} onChange={(v) => setSettings({ previewAutoRefresh: v })} />
          <Toggle label="Pulisci il terminale a ogni esecuzione" checked={s.clearTerminalOnRun} onChange={(v) => setSettings({ clearTerminalOnRun: v })} />
        </section>
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-ide-fg">Scorciatoie da tastiera</h3>
          <div className="space-y-1">
            {SHORTCUTS.map(([k, d]) => (
              <div key={k} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-ide-muted">{d}</span>
                <Kbd>{k}</Kbd>
              </div>
            ))}
          </div>
        </section>
        <Button variant="secondary" size="sm" onClick={() => setSettings({ ...DEFAULT_SETTINGS, userName: s.userName })}>Ripristina predefinite</Button>
      </div>
    </div>
  );
}
