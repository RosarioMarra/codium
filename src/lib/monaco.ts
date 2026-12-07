// Istanza locale di monaco-editor (condivisa con y-monaco), worker, temi ed Emmet.
import * as monaco from 'monaco-editor';
import { emmetHTML, emmetCSS } from 'emmet-monaco-es';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
// @ts-expect-error modulo interno senza tipi
import { conf as pythonConf } from 'monaco-editor/esm/vs/basic-languages/python/python.js';

self.MonacoEnvironment = {
  getWorker(_id: string, label: string) {
    if (label === 'json') return new JsonWorker();
    if (label === 'css' || label === 'scss' || label === 'less') return new CssWorker();
    if (label === 'html' || label === 'handlebars' || label === 'razor') return new HtmlWorker();
    if (label === 'typescript' || label === 'javascript') return new TsWorker();
    return new EditorWorker();
  },
};

// Top-level await e funzioni globali input()/readLine() nei file JS/TS
const extraLib = `declare function input(prompt?: string): Promise<string>;\ndeclare function readLine(): string | null;\n`;
for (const d of [monaco.languages.typescript.javascriptDefaults, monaco.languages.typescript.typescriptDefaults]) {
  d.addExtraLib(extraLib, 'ts:codium-globals.d.ts');
  d.setCompilerOptions({
    ...d.getCompilerOptions(),
    target: monaco.languages.typescript.ScriptTarget.ES2020,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    allowNonTsExtensions: true,
    allowJs: true,
    checkJs: false,
  });
  // 1375/1378: top-level await; 2451/2393: dichiarazioni ripetute tra file indipendenti; 1208: file non-modulo
  d.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false, diagnosticCodesToIgnore: [1375, 1378, 2451, 2393, 1208] });
  d.setEagerModelSync(true);
}

// Python: rientro automatico dopo ":" e dopo return/pass/break (come VS Code)
(pythonConf as monaco.languages.LanguageConfiguration).onEnterRules = [
  { beforeText: /:\s*(#.*)?$/, action: { indentAction: monaco.languages.IndentAction.Indent } },
  { beforeText: /^\s*(?:return|pass|break|continue|raise)\b.*$/, action: { indentAction: monaco.languages.IndentAction.Outdent } },
];

emmetHTML(monaco, ['html', 'php']);
emmetCSS(monaco, ['css', 'scss', 'less']);

monaco.editor.defineTheme('codium-dark', {
  base: 'vs-dark', inherit: true, rules: [{ token: 'comment', fontStyle: 'italic' }],
  colors: {
    'editor.background': '#16171d', 'editor.lineHighlightBackground': '#1f2029', 'editorLineNumber.foreground': '#4b4e5c',
    'editorLineNumber.activeForeground': '#c4c7d4', 'editorGutter.background': '#16171d', 'editorWidget.background': '#1c1d25',
    'editor.selectionBackground': '#6366f155', 'editorIndentGuide.background1': '#26283244', 'minimap.background': '#16171d',
    'editorStickyScroll.background': '#16171d', 'editorStickyScrollHover.background': '#1f2029',
  },
});
monaco.editor.defineTheme('codium-midnight', {
  base: 'vs-dark', inherit: true, rules: [{ token: 'comment', fontStyle: 'italic', foreground: '5c6a8a' }, { token: 'keyword', foreground: 'c792ea' }, { token: 'string', foreground: 'c3e88d' }, { token: 'number', foreground: 'f78c6c' }],
  colors: {
    'editor.background': '#0b1020', 'editor.lineHighlightBackground': '#121a33', 'editorLineNumber.foreground': '#3a4566',
    'editorLineNumber.activeForeground': '#a5b4fc', 'editorGutter.background': '#0b1020', 'editorWidget.background': '#10172b',
    'editor.selectionBackground': '#818cf844', 'minimap.background': '#0b1020', 'editorStickyScroll.background': '#0b1020',
  },
});
monaco.editor.defineTheme('codium-light', {
  base: 'vs', inherit: true, rules: [{ token: 'comment', fontStyle: 'italic' }],
  colors: { 'editor.background': '#ffffff', 'editor.lineHighlightBackground': '#f4f4f8', 'editorLineNumber.foreground': '#a1a1aa', 'editor.selectionBackground': '#6366f133' },
});

export { monaco };
