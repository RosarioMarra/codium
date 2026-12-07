import Editor, { type OnMount } from '@monaco-editor/react';
import { getLanguage } from '../lib/languages';

export interface CodeEditorProps {
  value?: string;
  language: string; // id interno (python, cpp, …)
  onChange?: (v: string) => void;
  onMount?: OnMount;
  readOnly?: boolean;
  height?: string | number;
  path?: string;
  fontSize?: number;
}

export default function CodeEditor({ value, language, onChange, onMount, readOnly, height = '100%', path, fontSize = 14 }: CodeEditorProps) {
  return (
    <Editor
      height={height}
      theme="vs-dark"
      path={path}
      language={getLanguage(language).monaco}
      value={value}
      onChange={(v) => onChange?.(v ?? '')}
      onMount={onMount}
      loading={<div className="p-4 text-sm text-zinc-500">Caricamento editor…</div>}
      options={{
        readOnly,
        fontSize,
        fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
        fontLigatures: true,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: 4,
        renderWhitespace: 'selection',
        bracketPairColorization: { enabled: true },
        smoothScrolling: true,
        padding: { top: 12 },
      }}
    />
  );
}
