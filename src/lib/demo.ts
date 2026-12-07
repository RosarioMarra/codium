import { now, uid, update } from './store';
import type { Exercise, TestCase } from './types';

const t = (name: string, input: string, expected: string, hidden = false, weight = 1): TestCase => ({
  id: uid(), name, input, expected_output: expected, is_hidden: hidden, weight,
});

/** Crea una classe di esempio con esercizi pronti e un progetto. */
export function loadDemo(teacherName: string): string {
  const classId = uid();
  const ts = now();
  const ex = (e: Omit<Exercise, 'id' | 'classId' | 'createdAt' | 'updatedAt' | 'published' | 'dueAt'>): Exercise => ({
    ...e, id: uid(), classId, published: true, dueAt: null, createdAt: ts, updatedAt: ts,
  });
  const exercises: Exercise[] = [
    ex({
      title: 'Somma dei primi n numeri',
      description: '## Consegna\n\nLeggi un intero `n` e stampa la somma dei numeri da 1 a `n`.\n\n### Esempio\n\nInput:\n```\n5\n```\nOutput:\n```\n15\n```\n',
      language: 'python', difficulty: 'easy', points: 100, position: 0,
      starterCode: 'n = int(input())\n# scrivi qui la tua soluzione\n',
      solution: 'n = int(input())\nprint(n * (n + 1) // 2)\n',
      tests: [t('Esempio', '5', '15'), t('Caso minimo', '1', '1'), t('Numero grande', '1000', '500500', true, 2)],
    }),
    ex({
      title: 'FizzBuzz',
      description: '## Consegna\n\nLeggi un intero `n` e stampa i numeri da 1 a `n`, uno per riga, ma:\n\n- al posto dei multipli di 3 stampa `Fizz`\n- al posto dei multipli di 5 stampa `Buzz`\n- al posto dei multipli di entrambi stampa `FizzBuzz`\n',
      language: 'javascript', difficulty: 'easy', points: 100, position: 1,
      starterCode: "const n = Number(await input());\n\nfor (let i = 1; i <= n; i++) {\n  // completa qui\n}\n",
      solution: "const n = Number(await input());\nfor (let i = 1; i <= n; i++) {\n  console.log(i % 15 === 0 ? 'FizzBuzz' : i % 3 === 0 ? 'Fizz' : i % 5 === 0 ? 'Buzz' : i);\n}\n",
      tests: [t('Fino a 5', '5', '1\n2\nFizz\n4\nBuzz'), t('Fino a 15', '15', '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz', true, 2)],
    }),
    ex({
      title: 'Parola palindroma',
      description: '## Consegna\n\nLeggi una parola e stampa `SI` se è palindroma (si legge uguale al contrario, ignorando maiuscole e minuscole), altrimenti `NO`.\n',
      language: 'python', difficulty: 'medium', points: 100, position: 2,
      starterCode: 'parola = input()\n',
      solution: "p = input().strip().lower()\nprint('SI' if p == p[::-1] else 'NO')\n",
      tests: [t('Anna', 'Anna', 'SI'), t('Codium', 'Codium', 'NO'), t('Radar', 'Radar', 'SI', true)],
    }),
    ex({
      title: 'Studenti promossi',
      description: '## Consegna\n\nCompleta la query per stampare, in ordine alfabetico, il **nome** degli studenti con voto maggiore o uguale a 6.\n',
      language: 'sql', difficulty: 'medium', points: 100, position: 3,
      starterCode: "CREATE TABLE studenti (nome TEXT, voto INTEGER);\nINSERT INTO studenti VALUES ('Sara', 8), ('Luca', 5), ('Anna', 9), ('Marco', 6);\n\n-- scrivi qui la query\n",
      solution: "CREATE TABLE studenti (nome TEXT, voto INTEGER);\nINSERT INTO studenti VALUES ('Sara', 8), ('Luca', 5), ('Anna', 9), ('Marco', 6);\nSELECT nome FROM studenti WHERE voto >= 6 ORDER BY nome;\n",
      tests: [t('Risultato', '', 'Anna\nMarco\nSara')],
    }),
  ];
  const wsId = uid();
  update((d) => {
    d.classes.push({
      id: classId, name: 'Informatica 3A (esempio)', description: 'Classe di esempio con esercizi in Python, JavaScript e SQL.',
      color: '#6366f1', myRole: 'teacher', teacherName, archived: false, createdAt: ts, updatedAt: ts,
    });
    d.announcements.push({ id: uid(), classId, title: 'Benvenuti!', body: 'Risolvete gli esercizi e consegnate: la correzione è **automatica**.', createdAt: ts });
    d.exercises.push(...exercises);
    d.workspaces.push({
      id: wsId, name: 'Calcolatrice (esempio)', description: 'Progetto Python su più file.', language: 'python', entry: 'main.py',
      files: [
        { path: 'main.py', content: 'from operazioni import somma, prodotto\n\na = int(input("a = "))\nb = int(input("b = "))\nprint()\nprint("Somma:", somma(a, b))\nprint("Prodotto:", prodotto(a, b))\n' },
        { path: 'operazioni.py', content: 'def somma(a, b):\n    return a + b\n\n\ndef prodotto(a, b):\n    return a * b\n' },
      ],
      createdAt: ts, updatedAt: ts,
    });
  });
  return classId;
}
