import { extOf } from './languages';

type Parser = { parser: string; plugins: () => Promise<unknown[]> };

const est = () => import('prettier/plugins/estree');
const PARSERS: Record<string, Parser> = {
  js: { parser: 'babel', plugins: async () => [await import('prettier/plugins/babel'), await est()] },
  mjs: { parser: 'babel', plugins: async () => [await import('prettier/plugins/babel'), await est()] },
  jsx: { parser: 'babel', plugins: async () => [await import('prettier/plugins/babel'), await est()] },
  ts: { parser: 'typescript', plugins: async () => [await import('prettier/plugins/typescript'), await est()] },
  tsx: { parser: 'typescript', plugins: async () => [await import('prettier/plugins/typescript'), await est()] },
  json: { parser: 'json', plugins: async () => [await import('prettier/plugins/babel'), await est()] },
  css: { parser: 'css', plugins: async () => [await import('prettier/plugins/postcss')] },
  scss: { parser: 'scss', plugins: async () => [await import('prettier/plugins/postcss')] },
  less: { parser: 'less', plugins: async () => [await import('prettier/plugins/postcss')] },
  html: { parser: 'html', plugins: async () => [await import('prettier/plugins/html'), await import('prettier/plugins/postcss'), await import('prettier/plugins/babel'), await est()] },
  md: { parser: 'markdown', plugins: async () => [await import('prettier/plugins/markdown')] },
  yaml: { parser: 'yaml', plugins: async () => [await import('prettier/plugins/yaml')] },
  yml: { parser: 'yaml', plugins: async () => [await import('prettier/plugins/yaml')] },
};

export const canPrettier = (path: string) => extOf(path) in PARSERS;

/** Formatta con Prettier (caricato solo quando serve). Restituisce null se non supportato. */
export async function formatCode(path: string, code: string, tabWidth: number): Promise<string | null> {
  const p = PARSERS[extOf(path)];
  if (!p) return null;
  const prettier = await import('prettier/standalone');
  const plugins = (await p.plugins()) as never;
  return prettier.format(code, { parser: p.parser, plugins, tabWidth, singleQuote: true, printWidth: 100 });
}
