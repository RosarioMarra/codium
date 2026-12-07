export interface TemplateFile {
  path: string;
  content: string;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  language: string;
  entry: string;
  files: TemplateFile[];
}

/** Progetto minimo per ogni linguaggio. */
const STARTERS: Record<string, TemplateFile[]> = {
  python: [{ path: 'main.py', content: 'nome = input("Come ti chiami? ")\nprint(f"Ciao, {nome}!")\n' }],
  javascript: [{ path: 'main.js', content: "const nome = await input('Come ti chiami? ');\nconsole.log(`Ciao, ${nome}!`);\n" }],
  typescript: [{ path: 'main.ts', content: "function saluta(nome: string): string {\n  return `Ciao, ${nome}!`;\n}\n\nconst nome: string = await input('Come ti chiami? ');\nconsole.log(saluta(nome));\n" }],
  web: [
    { path: 'index.html', content: '<!DOCTYPE html>\n<html lang="it">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>La mia pagina</title>\n  <link rel="stylesheet" href="style.css" />\n</head>\n<body>\n  <main>\n    <h1>Ciao dal web!</h1>\n    <p>Modifica i file: l’anteprima si aggiorna da sola.</p>\n    <button id="btn">Cliccami</button>\n    <p id="out"></p>\n  </main>\n  <script src="script.js"></script>\n</body>\n</html>\n' },
    { path: 'style.css', content: 'body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #f8fafc;\n  color: #0f172a;\n}\n\nbutton {\n  padding: 0.6rem 1.2rem;\n  border: 0;\n  border-radius: 8px;\n  background: #6366f1;\n  color: white;\n  font-size: 1rem;\n  cursor: pointer;\n}\n' },
    { path: 'script.js', content: "let clic = 0;\ndocument.getElementById('btn').addEventListener('click', () => {\n  clic++;\n  document.getElementById('out').textContent = `Hai cliccato ${clic} volte`;\n  console.log('clic', clic);\n});\n" },
  ],
  sql: [{ path: 'main.sql', content: "CREATE TABLE studenti (id INTEGER PRIMARY KEY, nome TEXT, voto INTEGER);\nINSERT INTO studenti (nome, voto) VALUES ('Anna', 9), ('Luca', 7), ('Sara', 8);\n\nSELECT nome, voto FROM studenti ORDER BY voto DESC;\n" }],
  markdown: [{ path: 'README.md', content: '# Titolo\n\nScrivi qui i tuoi **appunti**.\n\n- elenco puntato\n- `codice` in linea\n\n```python\nprint("blocchi di codice")\n```\n' }],
  java: [{ path: 'Main.java', content: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String nome = sc.hasNextLine() ? sc.nextLine() : "mondo";\n        System.out.println("Ciao, " + nome + "!");\n    }\n}\n' }],
  c: [{ path: 'main.c', content: '#include <stdio.h>\n\nint main(void) {\n    char nome[100] = "mondo";\n    scanf("%99s", nome);\n    printf("Ciao, %s!\\n", nome);\n    return 0;\n}\n' }],
  cpp: [{ path: 'main.cpp', content: '#include <iostream>\n#include <string>\n\nint main() {\n    std::string nome;\n    if (!std::getline(std::cin, nome) || nome.empty()) nome = "mondo";\n    std::cout << "Ciao, " << nome << "!" << std::endl;\n}\n' }],
  csharp: [{ path: 'Program.cs', content: 'using System;\n\nclass Program {\n    static void Main() {\n        var nome = Console.ReadLine();\n        if (string.IsNullOrEmpty(nome)) nome = "mondo";\n        Console.WriteLine($"Ciao, {nome}!");\n    }\n}\n' }],
  go: [{ path: 'main.go', content: 'package main\n\nimport (\n\t"bufio"\n\t"fmt"\n\t"os"\n\t"strings"\n)\n\nfunc main() {\n\tr := bufio.NewReader(os.Stdin)\n\tnome, _ := r.ReadString(\'\\n\')\n\tnome = strings.TrimSpace(nome)\n\tif nome == "" {\n\t\tnome = "mondo"\n\t}\n\tfmt.Printf("Ciao, %s!\\n", nome)\n}\n' }],
  rust: [{ path: 'main.rs', content: 'use std::io;\n\nfn main() {\n    let mut nome = String::new();\n    io::stdin().read_line(&mut nome).unwrap();\n    let nome = if nome.trim().is_empty() { "mondo" } else { nome.trim() };\n    println!("Ciao, {}!", nome);\n}\n' }],
  php: [{ path: 'main.php', content: "<?php\n$nome = trim(fgets(STDIN) ?: '');\nif ($nome === '') $nome = 'mondo';\necho \"Ciao, $nome!\\n\";\n" }],
  ruby: [{ path: 'main.rb', content: "nome = (gets || '').strip\nnome = 'mondo' if nome.empty?\nputs \"Ciao, #{nome}!\"\n" }],
  kotlin: [{ path: 'main.kt', content: 'fun main() {\n    val nome = readLine()?.takeIf { it.isNotBlank() } ?: "mondo"\n    println("Ciao, $nome!")\n}\n' }],
  swift: [{ path: 'main.swift', content: 'let nome = readLine() ?? "mondo"\nprint("Ciao, \\(nome.isEmpty ? "mondo" : nome)!")\n' }],
  bash: [{ path: 'main.sh', content: 'read nome\necho "Ciao, ${nome:-mondo}!"\n' }],
};

export function starterFor(language: string): TemplateFile[] {
  return (STARTERS[language] ?? STARTERS.python).map((f) => ({ ...f }));
}

/** Progetti di esempio più ricchi. */
export const TEMPLATES: Template[] = [
  {
    id: 'py-guess', name: 'Indovina il numero', description: 'Gioco interattivo in Python con input()', language: 'python', entry: 'main.py',
    files: [{ path: 'main.py', content: 'import random\n\nsegreto = random.randint(1, 100)\ntentativi = 0\nprint("Ho pensato un numero tra 1 e 100. Indovinalo!")\n\nwhile True:\n    try:\n        n = int(input("> "))\n    except ValueError:\n        print("Scrivi un numero intero.")\n        continue\n    tentativi += 1\n    if n < segreto:\n        print("Troppo basso")\n    elif n > segreto:\n        print("Troppo alto")\n    else:\n        print(f"Esatto! Ce l\'hai fatta in {tentativi} tentativi.")\n        break\n' }],
  },
  {
    id: 'py-modules', name: 'Python a moduli', description: 'Più file importati tra loro, con classi', language: 'python', entry: 'main.py',
    files: [
      { path: 'main.py', content: 'from geometria import Rettangolo, Cerchio\nfrom utils.formattazione import tabella\n\nfigure = [Rettangolo(3, 4), Cerchio(2), Rettangolo(5, 1.5)]\nprint(tabella([(f.nome, f"{f.area():.2f}", f"{f.perimetro():.2f}") for f in figure], ["Figura", "Area", "Perimetro"]))\n' },
      { path: 'geometria.py', content: 'import math\n\n\nclass Figura:\n    nome = "figura"\n\n    def area(self) -> float:\n        raise NotImplementedError\n\n    def perimetro(self) -> float:\n        raise NotImplementedError\n\n\nclass Rettangolo(Figura):\n    nome = "rettangolo"\n\n    def __init__(self, b: float, h: float):\n        self.b, self.h = b, h\n\n    def area(self):\n        return self.b * self.h\n\n    def perimetro(self):\n        return 2 * (self.b + self.h)\n\n\nclass Cerchio(Figura):\n    nome = "cerchio"\n\n    def __init__(self, r: float):\n        self.r = r\n\n    def area(self):\n        return math.pi * self.r ** 2\n\n    def perimetro(self):\n        return 2 * math.pi * self.r\n' },
      { path: 'utils/__init__.py', content: '' },
      { path: 'utils/formattazione.py', content: 'def tabella(righe, intestazioni):\n    larghezze = [max(len(str(x)) for x in col) for col in zip(intestazioni, *righe)]\n    riga = lambda valori: " | ".join(str(v).ljust(w) for v, w in zip(valori, larghezze))\n    sep = "-+-".join("-" * w for w in larghezze)\n    return "\\n".join([riga(intestazioni), sep, *map(riga, righe)])\n' },
    ],
  },
  {
    id: 'web-todo', name: 'App lista attività', description: 'HTML, CSS e JavaScript con salvataggio locale', language: 'web', entry: 'index.html',
    files: [
      { path: 'index.html', content: '<!DOCTYPE html>\n<html lang="it">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Attività</title>\n  <link rel="stylesheet" href="css/style.css" />\n</head>\n<body>\n  <main class="card">\n    <h1>Le mie attività</h1>\n    <form id="form">\n      <input id="testo" placeholder="Nuova attività…" autocomplete="off" />\n      <button>Aggiungi</button>\n    </form>\n    <ul id="lista"></ul>\n    <p id="conteggio"></p>\n  </main>\n  <script src="js/app.js"></script>\n</body>\n</html>\n' },
      { path: 'css/style.css', content: '* { box-sizing: border-box; }\nbody {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  font-family: system-ui, sans-serif;\n  background: linear-gradient(135deg, #312e81, #0f172a);\n}\n.card {\n  width: min(420px, 92vw);\n  background: white;\n  border-radius: 16px;\n  padding: 24px;\n  box-shadow: 0 20px 50px #0006;\n}\nform { display: flex; gap: 8px; }\ninput { flex: 1; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 1rem; }\nbutton { padding: 10px 14px; border: 0; border-radius: 8px; background: #6366f1; color: white; cursor: pointer; }\nul { list-style: none; padding: 0; }\nli { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid #f1f5f9; }\nli.fatta span { text-decoration: line-through; color: #94a3b8; }\nli button { margin-left: auto; background: #ef4444; padding: 4px 8px; }\n#conteggio { color: #64748b; font-size: 0.9rem; }\n' },
      { path: 'js/app.js', content: "const KEY = 'attivita';\nlet attivita = JSON.parse(localStorage.getItem(KEY) || '[]');\n\nconst lista = document.getElementById('lista');\nconst form = document.getElementById('form');\nconst testo = document.getElementById('testo');\n\nfunction salva() {\n  localStorage.setItem(KEY, JSON.stringify(attivita));\n}\n\nfunction disegna() {\n  lista.innerHTML = '';\n  attivita.forEach((a, i) => {\n    const li = document.createElement('li');\n    li.className = a.fatta ? 'fatta' : '';\n    li.innerHTML = `<input type=\"checkbox\" ${a.fatta ? 'checked' : ''}/><span></span><button>✕</button>`;\n    li.querySelector('span').textContent = a.testo;\n    li.querySelector('input').onchange = () => { a.fatta = !a.fatta; salva(); disegna(); };\n    li.querySelector('button').onclick = () => { attivita.splice(i, 1); salva(); disegna(); };\n    lista.append(li);\n  });\n  const restanti = attivita.filter((a) => !a.fatta).length;\n  document.getElementById('conteggio').textContent = `${restanti} da fare su ${attivita.length}`;\n}\n\nform.addEventListener('submit', (e) => {\n  e.preventDefault();\n  if (!testo.value.trim()) return;\n  attivita.push({ testo: testo.value.trim(), fatta: false });\n  testo.value = '';\n  salva();\n  disegna();\n  console.log('Aggiunta attività', attivita.length);\n});\n\ndisegna();\n" },
    ],
  },
  {
    id: 'js-algo', name: 'Algoritmi di ordinamento', description: 'Bubble, insertion e merge sort a confronto', language: 'javascript', entry: 'main.js',
    files: [{ path: 'main.js', content: "function bubbleSort(a) {\n  a = [...a];\n  for (let i = 0; i < a.length; i++)\n    for (let j = 0; j < a.length - i - 1; j++)\n      if (a[j] > a[j + 1]) [a[j], a[j + 1]] = [a[j + 1], a[j]];\n  return a;\n}\n\nfunction insertionSort(a) {\n  a = [...a];\n  for (let i = 1; i < a.length; i++) {\n    const x = a[i];\n    let j = i - 1;\n    while (j >= 0 && a[j] > x) a[j + 1] = a[j--];\n    a[j + 1] = x;\n  }\n  return a;\n}\n\nfunction mergeSort(a) {\n  if (a.length < 2) return a;\n  const m = a.length >> 1;\n  const l = mergeSort(a.slice(0, m)), r = mergeSort(a.slice(m));\n  const out = [];\n  while (l.length && r.length) out.push(l[0] <= r[0] ? l.shift() : r.shift());\n  return [...out, ...l, ...r];\n}\n\nconst dati = Array.from({ length: 3000 }, () => Math.floor(Math.random() * 10000));\nfor (const fn of [bubbleSort, insertionSort, mergeSort]) {\n  const t = performance.now();\n  fn(dati);\n  console.log(`${fn.name.padEnd(14)} ${(performance.now() - t).toFixed(1)} ms`);\n}\n" }],
  },
  {
    id: 'ts-oop', name: 'TypeScript a oggetti', description: 'Interfacce, classi e tipi generici', language: 'typescript', entry: 'main.ts',
    files: [{ path: 'main.ts', content: "interface Prodotto {\n  nome: string;\n  prezzo: number;\n}\n\nclass Carrello<T extends Prodotto> {\n  private articoli: T[] = [];\n\n  aggiungi(p: T): this {\n    this.articoli.push(p);\n    return this;\n  }\n\n  get totale(): number {\n    return this.articoli.reduce((s, p) => s + p.prezzo, 0);\n  }\n\n  stampa(): void {\n    for (const p of this.articoli) console.log(`${p.nome.padEnd(10)} € ${p.prezzo.toFixed(2)}`);\n    console.log(`${'Totale'.padEnd(10)} € ${this.totale.toFixed(2)}`);\n  }\n}\n\nnew Carrello<Prodotto>()\n  .aggiungi({ nome: 'Quaderno', prezzo: 2.5 })\n  .aggiungi({ nome: 'Penna', prezzo: 1.2 })\n  .aggiungi({ nome: 'Zaino', prezzo: 35 })\n  .stampa();\n" }],
  },
  {
    id: 'sql-school', name: 'Database scuola', description: 'Tabelle collegate, JOIN e GROUP BY', language: 'sql', entry: 'main.sql',
    files: [{ path: 'main.sql', content: "CREATE TABLE classi (id INTEGER PRIMARY KEY, nome TEXT);\nCREATE TABLE studenti (id INTEGER PRIMARY KEY, nome TEXT, classe_id INTEGER REFERENCES classi(id));\nCREATE TABLE voti (studente_id INTEGER REFERENCES studenti(id), materia TEXT, voto INTEGER);\n\nINSERT INTO classi VALUES (1, '3A'), (2, '3B');\nINSERT INTO studenti VALUES (1, 'Anna', 1), (2, 'Luca', 1), (3, 'Sara', 2), (4, 'Marco', 2);\nINSERT INTO voti VALUES (1, 'Informatica', 9), (1, 'Matematica', 8), (2, 'Informatica', 6), (2, 'Matematica', 7),\n  (3, 'Informatica', 10), (3, 'Matematica', 9), (4, 'Informatica', 5), (4, 'Matematica', 6);\n\n-- Media per studente\nSELECT s.nome, c.nome AS classe, ROUND(AVG(v.voto), 2) AS media\nFROM studenti s\nJOIN classi c ON c.id = s.classe_id\nJOIN voti v ON v.studente_id = s.id\nGROUP BY s.id\nORDER BY media DESC;\n\n-- Media per classe e materia\nSELECT c.nome AS classe, v.materia, ROUND(AVG(v.voto), 2) AS media\nFROM voti v\nJOIN studenti s ON s.id = v.studente_id\nJOIN classi c ON c.id = s.classe_id\nGROUP BY c.id, v.materia;\n" }],
  },
];
