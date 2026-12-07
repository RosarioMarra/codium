# Codium — IDE nel browser

Un IDE online moderno, ispirato a VS Code: scegli il linguaggio e programma subito.
Nessun account e nessun database: i progetti restano nel browser o direttamente nelle cartelle del tuo computer.

**Demo:** https://rosariomarra.github.io/codium/

## Funzioni

- **Linguaggi**: Python, JavaScript, TypeScript, HTML/CSS/JS, SQL e Markdown girano nel browser (WebAssembly e Web Worker).
  Java, C, C++, C#, Go, Rust, PHP, Ruby, Kotlin, Swift e Bash hanno l'editor completo e si eseguono con un server Piston opzionale.
- **Editor**: Monaco (lo stesso di VS Code) con IntelliSense, controllo dei tipi TS/JS tra file, Emmet per HTML/CSS,
  parentesi colorate, sticky scroll, minimappa, multi-cursore, schede trascinabili e in anteprima, breadcrumb.
- **Terminale interattivo**: output in streaming, `input()` interattivo (Python e JS), pulsante Stop, tabelle per i risultati SQL.
- **Console (REPL)**: Python con le variabili dell'ultima esecuzione, JavaScript e SQLite.
- **Problemi**: errori e avvisi di tutto il progetto, cliccabili.
- **Anteprima live** dei siti (con viste telefono/tablet e console collegata al terminale) e dei file Markdown.
- **Esplora risorse**: cartelle, trascinamento per spostare, caricamento di file/cartelle/ZIP, menu contestuale, file principale.
- **Ricerca e sostituzione** in tutti i file (maiuscole, parola intera, regex, filtro file).
- **Tavolozza comandi** (`Ctrl+Shift+P`), apertura rapida dei file (`Ctrl+P`), vai alla riga (`Ctrl+G`), modalità Zen.
- **Formattazione** con Prettier (JS, TS, HTML, CSS, JSON, Markdown, YAML), anche al salvataggio.
- **Cartelle del computer**: “Apri cartella” (Chrome/Edge) legge e salva i file direttamente sul disco.
- **Condivisione**: link che contiene l'intero progetto compresso, oppure download `.zip`.
- **Sessione live**: modifica in tempo reale con cursori colorati, partecipanti e chat.
- **Temi**: scuro, mezzanotte, chiaro, contrasto elevato; impostazioni dell'editor personalizzabili.
- Pacchetti Python (numpy, pandas, …) scaricati automaticamente alla prima importazione.

## Avvio in locale

```bash
npm install
npm run dev
```

Build di produzione: `npm run build` (output in `dist/`, pubblicato su GitHub Pages dal workflow `.github/workflows/pages.yml`).

## Opzioni (`.env`)

| Variabile | A cosa serve |
| --- | --- |
| `VITE_PISTON_URL` | Server [Piston](https://github.com/engineer-man/piston) per eseguire i linguaggi compilati (`docker compose up -d`, poi `scripts/install-runtimes.sh`). |
| `VITE_COLLAB_WS_URL` | Relay y-websocket per le sessioni live tra computer diversi (`npm run collab-server`). Senza relay la sessione funziona tra schede dello stesso browser. |

## Scorciatoie principali

| Tasti | Azione |
| --- | --- |
| `Ctrl+Invio` / `F5` | Esegui |
| `Shift+F5` | Interrompi |
| `Ctrl+S` | Salva |
| `Ctrl+P` | Vai al file |
| `Ctrl+Shift+P` / `F1` | Tavolozza comandi |
| `Ctrl+B` / `Ctrl+J` | Barra laterale / pannello |
| `Ctrl+Shift+F` | Cerca nei file |
| `Ctrl+Shift+V` | Anteprima |
| `Shift+Alt+F` | Formatta |
| `Alt+N` / `Alt+W` | Nuovo file / chiudi scheda |
