export type RunnerKind = 'browser' | 'remote';

export interface Language {
  id: string;
  label: string;
  monaco: string;
  piston: string;
  ext: string;
  mainFile: string;
  runner: RunnerKind;
  template: string;
}

export const LANGUAGES: Language[] = [
  {
    id: 'python', label: 'Python', monaco: 'python', piston: 'python', ext: 'py', mainFile: 'main.py', runner: 'browser',
    template: `def saluta(nome):\n    return f"Ciao, {nome}!"\n\nnome = input() or "mondo"\nprint(saluta(nome))\n`,
  },
  {
    id: 'javascript', label: 'JavaScript', monaco: 'javascript', piston: 'javascript', ext: 'js', mainFile: 'main.js', runner: 'browser',
    template: `const nome = (await input()) || 'mondo';\nconsole.log(\`Ciao, \${nome}!\`);\n`,
  },
  {
    id: 'typescript', label: 'TypeScript', monaco: 'typescript', piston: 'typescript', ext: 'ts', mainFile: 'main.ts', runner: 'browser',
    template: `function saluta(nome: string): string {\n  return \`Ciao, \${nome}!\`;\n}\nconst nome: string = (await input()) || 'mondo';\nconsole.log(saluta(nome));\n`,
  },
  {
    id: 'java', label: 'Java', monaco: 'java', piston: 'java', ext: 'java', mainFile: 'Main.java', runner: 'remote',
    template: `import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String nome = sc.hasNextLine() ? sc.nextLine() : "mondo";\n        System.out.println("Ciao, " + nome + "!");\n    }\n}\n`,
  },
  {
    id: 'c', label: 'C', monaco: 'c', piston: 'c', ext: 'c', mainFile: 'main.c', runner: 'remote',
    template: `#include <stdio.h>\n\nint main(void) {\n    char nome[100] = "mondo";\n    scanf("%99s", nome);\n    printf("Ciao, %s!\\n", nome);\n    return 0;\n}\n`,
  },
  {
    id: 'cpp', label: 'C++', monaco: 'cpp', piston: 'c++', ext: 'cpp', mainFile: 'main.cpp', runner: 'remote',
    template: `#include <iostream>\n#include <string>\n\nint main() {\n    std::string nome;\n    if (!std::getline(std::cin, nome) || nome.empty()) nome = "mondo";\n    std::cout << "Ciao, " << nome << "!" << std::endl;\n}\n`,
  },
  {
    id: 'csharp', label: 'C#', monaco: 'csharp', piston: 'csharp', ext: 'cs', mainFile: 'Program.cs', runner: 'remote',
    template: `using System;\n\nclass Program {\n    static void Main() {\n        var nome = Console.ReadLine();\n        if (string.IsNullOrEmpty(nome)) nome = "mondo";\n        Console.WriteLine($"Ciao, {nome}!");\n    }\n}\n`,
  },
  {
    id: 'go', label: 'Go', monaco: 'go', piston: 'go', ext: 'go', mainFile: 'main.go', runner: 'remote',
    template: `package main\n\nimport (\n\t"bufio"\n\t"fmt"\n\t"os"\n\t"strings"\n)\n\nfunc main() {\n\tr := bufio.NewReader(os.Stdin)\n\tnome, _ := r.ReadString('\\n')\n\tnome = strings.TrimSpace(nome)\n\tif nome == "" {\n\t\tnome = "mondo"\n\t}\n\tfmt.Printf("Ciao, %s!\\n", nome)\n}\n`,
  },
  {
    id: 'rust', label: 'Rust', monaco: 'rust', piston: 'rust', ext: 'rs', mainFile: 'main.rs', runner: 'remote',
    template: `use std::io;\n\nfn main() {\n    let mut nome = String::new();\n    io::stdin().read_line(&mut nome).unwrap();\n    let nome = if nome.trim().is_empty() { "mondo" } else { nome.trim() };\n    println!("Ciao, {}!", nome);\n}\n`,
  },
  {
    id: 'php', label: 'PHP', monaco: 'php', piston: 'php', ext: 'php', mainFile: 'main.php', runner: 'remote',
    template: `<?php\n$nome = trim(fgets(STDIN) ?: '');\nif ($nome === '') $nome = 'mondo';\necho "Ciao, $nome!\\n";\n`,
  },
  {
    id: 'ruby', label: 'Ruby', monaco: 'ruby', piston: 'ruby', ext: 'rb', mainFile: 'main.rb', runner: 'remote',
    template: `nome = (gets || '').strip\nnome = 'mondo' if nome.empty?\nputs "Ciao, #{nome}!"\n`,
  },
  {
    id: 'kotlin', label: 'Kotlin', monaco: 'kotlin', piston: 'kotlin', ext: 'kt', mainFile: 'main.kt', runner: 'remote',
    template: `fun main() {\n    val nome = readLine()?.takeIf { it.isNotBlank() } ?: "mondo"\n    println("Ciao, $nome!")\n}\n`,
  },
  {
    id: 'swift', label: 'Swift', monaco: 'swift', piston: 'swift', ext: 'swift', mainFile: 'main.swift', runner: 'remote',
    template: `let nome = readLine() ?? "mondo"\nprint("Ciao, \\(nome.isEmpty ? "mondo" : nome)!")\n`,
  },
  {
    id: 'bash', label: 'Bash', monaco: 'shell', piston: 'bash', ext: 'sh', mainFile: 'main.sh', runner: 'remote',
    template: `read nome\necho "Ciao, \${nome:-mondo}!"\n`,
  },
  {
    id: 'sql', label: 'SQL (SQLite)', monaco: 'sql', piston: 'sqlite3', ext: 'sql', mainFile: 'main.sql', runner: 'browser',
    template: `CREATE TABLE studenti (id INTEGER PRIMARY KEY, nome TEXT, voto INTEGER);\nINSERT INTO studenti (nome, voto) VALUES ('Anna', 9), ('Luca', 7), ('Sara', 8);\nSELECT nome, voto FROM studenti ORDER BY voto DESC;\n`,
  },
];

export const LANG_BY_ID: Record<string, Language> = Object.fromEntries(LANGUAGES.map((l) => [l.id, l]));

export function getLanguage(id: string): Language {
  return LANG_BY_ID[id] ?? LANGUAGES[0];
}

export function languageFromPath(path: string): Language | undefined {
  const ext = path.split('.').pop()?.toLowerCase();
  return LANGUAGES.find((l) => l.ext === ext);
}
