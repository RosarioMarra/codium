import type { TestCase, TestResult } from './types';
import { runCode } from './runners';
import { getLanguage } from './languages';

/** Normalizza l'output: rimuove spazi finali di riga e righe vuote finali. */
export function normalizeOutput(s: string): string {
  return s.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trimEnd();
}

export interface GradeOutcome {
  results: TestResult[];
  passed: number;
  total: number;
  score: number; // 0..points
  status: 'passed' | 'failed' | 'error';
}

export async function gradeCode(
  language: string,
  code: string,
  tests: TestCase[],
  points: number,
  onProgress?: (done: number, total: number) => void,
  reveal = false, // mostra anche i dettagli dei test nascosti (uso docente)
): Promise<GradeOutcome> {

  const lang = getLanguage(language);
  const results: TestResult[] = [];
  let weightOk = 0;
  let weightTot = 0;
  let hadError = false;
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    const r = await runCode({ language, files: [{ name: lang.mainFile, content: code }], stdin: t.input, timeoutMs: 5000 });
    const passed = r.exitCode === 0 && normalizeOutput(r.stdout) === normalizeOutput(t.expected_output);
    if (r.exitCode !== 0) hadError = true;
    weightTot += t.weight;
    if (passed) weightOk += t.weight;
    results.push({
      name: t.name,
      passed,
      hidden: t.is_hidden,
      input: t.is_hidden && !reveal ? undefined : t.input,
      expected: t.is_hidden && !reveal ? undefined : t.expected_output,
      actual: t.is_hidden && !reveal ? '' : r.stdout.slice(0, 5000),
      stderr: r.stderr.slice(0, 2000),
      timeMs: r.timeMs,
    });
    onProgress?.(i + 1, tests.length);
  }
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const score = weightTot ? Math.round((weightOk / weightTot) * points) : 0;
  const status = total > 0 && passed === total ? 'passed' : hadError && passed === 0 ? 'error' : 'failed';
  return { results, passed, total, score, status };
}
