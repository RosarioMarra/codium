import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { OnMount } from '@monaco-editor/react';
import { Play, Save, RotateCcw } from 'lucide-react';
import { getLanguage } from '../lib/languages';
import { runCode, type RunResult } from '../lib/runners';
import { now, uid, update } from '../lib/store';
import { useDialog } from '../components/dialogs';
import { Button } from '../components/ui';
import CodeEditor from '../components/CodeEditor';
import OutputPanel from '../components/OutputPanel';
import LanguageSelect from '../components/LanguageSelect';

const KEY = 'codium:playground';

function readSaved(): { language?: string; codes?: Record<string, string> } {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

export default function Playground() {
  const nav = useNavigate();
  const dlg = useDialog();
  const saved = readSaved();
  const [language, setLanguage] = useState(saved.language ?? 'python');
  const [codes, setCodes] = useState<Record<string, string>>(saved.codes ?? {});
  const [stdin, setStdin] = useState('');
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const runRef = useRef<() => void>(() => {});
  const code = codes[language] ?? getLanguage(language).template;

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ language, codes }));
    } catch {
      /* storage non disponibile */
    }
  }, [language, codes]);

  const run = async () => {
    setRunning(true);
    setResult(await runCode({ language, files: [{ name: getLanguage(language).mainFile, content: code }], stdin }));
    setRunning(false);
  };
  runRef.current = run;

  const saveAsProject = async () => {
    const name = (await dlg.prompt('Nome del progetto', `Playground ${getLanguage(language).label}`, 'Salva come progetto'))?.trim();
    if (!name) return;
    const id = uid();
    const main = getLanguage(language).mainFile;
    update((d) => {
      d.workspaces.push({ id, name, description: '', language, entry: main, files: [{ path: main, content: code }], createdAt: now(), updatedAt: now() });
    });
    nav(`/workspaces/${id}`);
  };

  const onMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-zinc-800 px-4 py-2">
        <h1 className="mr-2 font-semibold">Playground</h1>
        <LanguageSelect value={language} onChange={setLanguage} className="w-48 py-1" />
        <Button size="sm" variant="ghost" title="Ripristina modello" onClick={() => setCodes((c) => ({ ...c, [language]: getLanguage(language).template }))}><RotateCcw className="size-3.5" /></Button>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="secondary" onClick={saveAsProject}><Save className="size-3.5" /> Salva come progetto</Button>
          <Button size="sm" variant="success" onClick={run} loading={running}><Play className="size-3.5" /> Esegui</Button>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[3fr_2fr]">
        <div className="min-h-0 border-r border-zinc-800">
          <CodeEditor path={`playground.${getLanguage(language).ext}`} language={language} value={code} onChange={(v) => setCodes((c) => ({ ...c, [language]: v }))} onMount={onMount} />
        </div>
        <div className="grid min-h-0 grid-rows-[160px_1fr]">
          <div className="flex min-h-0 flex-col border-b border-zinc-800">
            <div className="border-b border-zinc-800 px-3 py-1.5 text-xs text-zinc-400">Input (stdin)</div>
            <textarea value={stdin} onChange={(e) => setStdin(e.target.value)} className="flex-1 resize-none bg-zinc-950 p-3 font-mono text-[13px] outline-none" spellCheck={false} placeholder="Una riga per ogni input()" />
          </div>
          <OutputPanel result={result} running={running} />
        </div>
      </div>
    </div>
  );
}
