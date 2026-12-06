# Codium

IDE online per imparare e insegnare a programmare: editor professionale (Monaco), 15 linguaggi,
classi con esercizi a correzione automatica, valutazioni dei docenti ed editing collaborativo in tempo reale.

## Funzionalità

| Area | Cosa offre |
| --- | --- |
| **IDE** | Editor Monaco (lo stesso di VS Code) con evidenziazione, autocompletamento, Ctrl+Invio per eseguire, stdin e console |
| **Linguaggi** | Python, JavaScript, TypeScript (eseguiti nel browser) · Java, C, C++, C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Bash, SQL (tramite server di esecuzione) |
| **Classi** | Creazione classi, codice/link di iscrizione, ruoli docente/studente, annunci in tempo reale, classifica, archiviazione |
| **Esercizi** | Consegna in Markdown, codice iniziale, soluzione di riferimento privata, casi di test (pubblici o nascosti, con peso), scadenza, difficoltà, punti, bozze |
| **Correzione** | Test eseguiti automaticamente alla consegna, storico consegne, generazione dell’output atteso dalla soluzione |
| **Valutazione** | Il docente rivede il codice, riesegue tutti i test (anche nascosti), assegna voto e feedback, esporta CSV |
| **Collaborazione** | Progetti multi-file condivisi: editing simultaneo (CRDT Yjs), cursori colorati degli altri utenti, presenza online, chat, inviti per username o codice, ruoli editor/sola lettura, fork, progetti pubblici |
| **Playground** | Editor rapido per provare codice in qualsiasi linguaggio, salvabile come progetto |

## Architettura

```
React + Vite + TypeScript + Tailwind
 ├─ Monaco Editor + y-monaco      editor e binding collaborativo
 ├─ Yjs su Supabase Realtime      canale privato "ws:<id>" per ogni progetto
 ├─ Web Worker / Pyodide          esecuzione JS, TS e Python nel browser
 └─ Piston (opzionale)            esecuzione degli altri linguaggi in sandbox
Supabase
 ├─ Auth                          email + password
 ├─ Postgres + RLS                tutte le tabelle protette da policy
 └─ Realtime                      chat, annunci, file, presenza, sync Yjs
```

### Database (`supabase/migrations`)

- `profiles` – profilo utente (creato automaticamente alla registrazione)
- `classes`, `class_members`, `announcements`
- `exercises`, `exercise_solutions` (solo docenti), `test_cases` (i test nascosti sono visibili solo ai docenti)
- `submissions` – consegne con risultati dei test, punteggio, voto e feedback (solo il docente può valutare)
- `workspaces`, `workspace_members`, `workspace_files`, `messages`
- RPC: `join_class`, `regenerate_join_code`, `add_class_member`, `join_workspace`, `invite_to_workspace`, `fork_workspace`, `class_leaderboard`
- Policy su `realtime.messages` perché solo i membri di un progetto possano entrare nel suo canale

## Avvio

1. **Supabase** – crea un progetto e applica la migrazione:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
   (oppure incolla `supabase/migrations/*.sql` nell’SQL editor della dashboard).
   In *Authentication → Providers* lascia attivo Email; per i test puoi disattivare la conferma email.
   In *Realtime → Settings* assicurati che i canali privati siano consentiti.

2. **Variabili d’ambiente**
   ```bash
   cp .env.example .env
   ```
   e inserisci URL e chiave pubblicabile del progetto.

3. **Avvio**
   ```bash
   npm install
   npm run dev
   ```

### Server di esecuzione (Java, C, C++, Go, Rust, …)

Python, JavaScript e TypeScript funzionano subito nel browser. Per gli altri linguaggi serve
[Piston](https://github.com/engineer-man/piston), un esecutore di codice in sandbox:

```bash
docker compose up -d
./scripts/install-runtimes.sh
```

Imposta poi `VITE_PISTON_URL=http://localhost:2000/api/v2` (o l’indirizzo del tuo server) nel `.env`.

## Note di sicurezza

- La correzione automatica gira nel browser dello studente: il punteggio automatico è indicativo.
  Il docente può rieseguire tutti i test (compresi quelli nascosti) e assegnare il voto definitivo,
  che solo i docenti possono scrivere (garantito da RLS + trigger).
- Il codice JavaScript gira in un Web Worker isolato con timeout; Python in WebAssembly (Pyodide).

## Script

| Comando | Descrizione |
| --- | --- |
| `npm run dev` | server di sviluppo |
| `npm run build` | build di produzione in `dist/` |
| `npm run typecheck` | controllo dei tipi |
