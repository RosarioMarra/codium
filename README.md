# Codium — programmare insieme, in classe e a casa

Un IDE online moderno, ispirato a VS Code, pensato per la scuola: il docente crea le sue classi, apre un file
e lo condivide; gli studenti vedono il codice scritto in tempo reale e, se il docente lo consente, scrivono anche loro.
L'editor si può usare anche senza account: i progetti restano nel browser o nelle cartelle del computer.

**Demo:** https://rosariomarra.github.io/codium/

## Classi, docenti e studenti (Firebase)

- **Accesso** con Google oppure con email e password (con verifica dell'email e recupero password).
- **Ruoli**: *studente* (predefinito), *docente* (approvato da un master), *master* (amministratore).
  Chi si registra come docente invia una richiesta che il master approva o rifiuta dalla pagina **Amministrazione**;
  il master può anche autorizzare in anticipo le email dei docenti, nominare altri master e cambiare il ruolo di ogni utente.
- **Classi**: ogni docente crea e gestisce le proprie classi (nome, materia, sezione, anno). Gli studenti entrano con il
  codice della classe, con il link/QR da proiettare oppure tramite invito via email (anche un elenco incollato).
- **Lezioni live**: dalla classe o dall'editor (pannello *Lezione live* → *Condividi con una classe*) il docente avvia una lezione;
  gli studenti la vedono nella loro area personale ed entrano con un clic. Modalità *solo visione* o *interazione* modificabile
  in ogni momento, “segui il docente”, presenti e chat. Alla fine il codice resta agli studenti.
- **Materiali ed esercizi** pubblicati nella classe: gli studenti ne aprono una copia personale.

Dati: Firestore (profili, classi, iscrizioni, lezioni, materiali) e Realtime Database (sincronizzazione del codice durante le lezioni).
La sicurezza è garantita dalle regole in `firestore.rules` e `database.rules.json`
(per pubblicarle: `npx firebase-tools deploy --only firestore:rules,database`). Il piano gratuito di Firebase
consente fino a 100 connessioni simultanee alle lezioni live.

## Funzioni dell'editor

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
- **Lezione live** (modalità aula): il docente condivide codice e QR code, gli studenti entrano dal proprio PC e vedono
  il codice scritto in tempo reale; modalità *solo visione* o *tutti scrivono*, “segui il docente”, presenti e chat.
- **Temi**: scuro, mezzanotte, chiaro, contrasto elevato; impostazioni dell'editor personalizzabili.
- Pacchetti Python (numpy, pandas, …) scaricati automaticamente alla prima importazione.

## Avvio in locale

```bash
npm install
npm run dev
```

Build di produzione: `npm run build` (output in `dist/`, pubblicato su GitHub Pages dal workflow `.github/workflows/pages.yml`).

## Modalità aula (lezione sulla rete locale)

Il PC del docente fa da server per la classe: nessun database e nessun account, funziona anche senza internet
purché docente e studenti siano sulla stessa rete (Wi-Fi della scuola o hotspot).

1. Sul PC del docente (serve [Node.js](https://nodejs.org) 20 o successivo, solo la prima volta `npm install`):
   ```bash
   npm run aula
   ```
   Il terminale mostra l’indirizzo per gli studenti (es. `http://192.168.1.20:5173/`) e un QR code.
2. Il docente apre l’indirizzo, crea o apre un progetto, va su **Lezione live** e preme **Avvia lezione**.
   Con **Proietta** mostra a schermo intero indirizzo, codice a 6 cifre e QR code.
3. Gli studenti aprono l’indirizzo, scrivono nome e codice e premono **Entra**: vedono il codice in tempo reale,
   possono eseguirlo sul proprio PC e, a fine lezione, tenerne una copia.

Note:
- **Solo visione**: solo il docente scrive; **Tutti scrivono**: il codice è condiviso come un documento.
- **Segui il docente**: lo studente vede sempre il file e la riga su cui sta scrivendo il docente
  (si disattiva se lo studente apre un altro file).
- Se il sistema operativo chiede il permesso del firewall, consenti l’accesso sulle reti private.
- Alcune reti scolastiche isolano i dispositivi tra loro: in quel caso usa un hotspot.
- Porta diversa: `PORT=8080 npm run aula` (su Windows: `set PORT=8080 && npm run aula`).
- I contenuti condivisi restano solo nella memoria del server e spariscono quando lo chiudi (`Ctrl+C`);
  ognuno conserva la propria copia nel browser.

## Opzioni (`.env`)

| Variabile | A cosa serve |
| --- | --- |
| `VITE_PISTON_URL` | Server [Piston](https://github.com/engineer-man/piston) per eseguire i linguaggi compilati (`docker compose up -d`, poi `scripts/install-runtimes.sh`). |
| `VITE_COLLAB_WS_URL` | Relay y-websocket esterno per le lezioni live quando l’app è pubblicata altrove (es. GitHub Pages). Con `npm run aula` non serve. |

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
