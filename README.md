# Codium

IDE online per imparare e insegnare a programmare: editor professionale (Monaco), 15 linguaggi,
classi con esercizi a correzione automatica, valutazioni dei docenti ed editing collaborativo in tempo reale.

**Nessun database e nessun account**: tutti i dati restano nel browser (localStorage) e si scambiano come pacchetti.

## Funzionalità

| Area | Cosa offre |
| --- | --- |
| **IDE** | Editor Monaco (lo stesso di VS Code), Ctrl+Invio per eseguire, stdin e console, progetti su più file |
| **Linguaggi nel browser** | Python (Pyodide, con import tra file), JavaScript, TypeScript, SQL (SQLite) |
| **Altri linguaggi** | Java, C, C++, C#, Go, Rust, PHP, Ruby, Kotlin, Swift, Bash: tramite un server di esecuzione Piston opzionale |
| **Classi** | Creazione classi, annunci in Markdown, classifica, archiviazione, classe di esempio pronta |
| **Esercizi** | Consegna in Markdown, codice iniziale, soluzione privata, test pubblici/nascosti con peso, scadenza, difficoltà, punti, bozze, ordinamento |
| **Correzione** | Test eseguiti alla consegna, storico consegne, generazione dell’output atteso dalla soluzione |
| **Valutazione** | Il docente rivede il codice, riesegue tutti i test (anche nascosti), assegna voto e feedback, esporta CSV |
| **Collaborazione** | Sessioni live su progetti: editing simultaneo (CRDT Yjs), cursori con nome, presenza, chat |
| **Dati** | Backup/ripristino completo, esportazione e importazione di progetti |

## Come si condivide senza server

| Chi | Cosa fa |
| --- | --- |
| Docente | *Classe → Condivisione → Esporta pacchetto studenti* (senza soluzioni né test nascosti) e lo invia agli studenti |
| Studente | *Dashboard → Importa pacchetto*, risolve gli esercizi, poi *Condivisione → Esporta le mie consegne* |
| Docente | *Importa consegne di uno studente*, rivede, riesegue i test nascosti e assegna il voto |

I pacchetti sono testo JSON: si copiano/incollano (email, chat, registro elettronico) oppure si salvano su file.

### Collaborazione in tempo reale

- **Schede dello stesso browser**: funziona subito (BroadcastChannel).
- **Dispositivi diversi**: serve un piccolo relay WebSocket senza database:
  ```bash
  npm run collab-server            # avvia il relay sulla porta 1234
  ```
  e nel `.env`: `VITE_COLLAB_WS_URL=ws://<indirizzo>:1234`.
  Chi apre un progetto condivide il *codice sessione*; gli altri lo inseriscono in *Progetti → Entra in una sessione*.

## Avvio

```bash
npm install
npm run dev
```

La build (`npm run build`) produce in `dist/` un sito statico pubblicabile su qualsiasi hosting
(GitHub Pages, Netlify, una cartella del server della scuola…). I runtime di Python e SQLite sono inclusi
in `dist/runtimes`, quindi l’app non scarica nulla da CDN esterni.

### Variabili d’ambiente (tutte facoltative)

Copia `.env.example` in `.env`:

| Variabile | Uso |
| --- | --- |
| `VITE_COLLAB_WS_URL` | relay per collaborare tra dispositivi |
| `VITE_PISTON_URL` | server di esecuzione per i linguaggi compilati |

### Server di esecuzione (Java, C, C++, Go, Rust, …)

```bash
docker compose up -d
./scripts/install-runtimes.sh
```

Poi `VITE_PISTON_URL=http://localhost:2000/api/v2` nel `.env`.

## Architettura

```
React + Vite + TypeScript + Tailwind
 ├─ src/lib/store.ts        dati nel localStorage (classi, esercizi, consegne, progetti)
 ├─ src/lib/share.ts        pacchetti di esportazione/importazione
 ├─ src/lib/collab.ts       Yjs su BroadcastChannel + relay y-websocket opzionale
 ├─ src/lib/runners/        Web Worker per JS/TS, Pyodide per Python, sql.js per SQL, Piston per il resto
 └─ src/lib/grading.ts      correzione automatica con test pesati
```

## Note

- La correzione automatica gira nel browser dello studente: il punteggio è indicativo. Il voto definitivo lo dà il docente,
  che riesegue la consegna anche con i test nascosti (che gli studenti non ricevono mai).
- I dati vivono in un solo browser: usa *Profilo → Esporta backup* per non perderli.
