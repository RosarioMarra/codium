import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight, Check, ChevronDown, Eye, School, MonitorPlay, UserPlus, Terminal, Users, MessageSquare, BookOpen,
  Globe, ShieldCheck, Lock, Server, KeyRound, ClipboardCheck, Building2, Menu, X, Crosshair,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { LANGUAGES } from '../lib/languages';
import { Spinner } from '../components/ui';
import { getAula } from '../lib/aula';
import { LogoMark } from '../components/LogoMark';
import { InstallButton } from '../components/InstallButton';

const NAV = [
  ['funzionalita', 'Funzionalità'],
  ['come-funziona', 'Come funziona'],
  ['scuole', 'Per le scuole'],
  ['sicurezza', 'Sicurezza'],
  ['domande', 'Domande'],
] as const;

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export default function Landing() {
  const { user, profile, loading } = useAuth();
  useEffect(() => {
    document.title = 'Codium — Il laboratorio di informatica nel browser';
  }, []);
  // in modalità aula (rete locale) si va subito all'editor con il codice della lezione
  if (getAula().aula) return <Navigate to="/progetti" replace />;
  if (loading) return <Spinner />;
  if (user && profile) return <Navigate to="/dashboard" replace />;
  if (user && !profile) return <Navigate to="/benvenuto" replace />;

  return (
    <div id="top" className="h-full overflow-auto scroll-smooth bg-white text-slate-900 antialiased [color-scheme:light]">
      <Header />
      <Hero />
      <Facts />
      <Features />
      <HowItWorks />
      <Audiences />
      <Schools />
      <Security />
      <Faq />
      <FinalCta />
      <Footer />
    </div>
  );
}

// ---------- elementi comuni ----------
function Logo({ light }: { light?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Codium, pagina iniziale">
      <LogoMark size={32} className={light ? 'text-white' : 'text-slate-800'} />
      <span className={`text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>Codium</span>
    </Link>
  );
}

function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-6 ${className}`}>{children}</div>;
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="text-sm font-semibold text-indigo-600">{children}</div>;
}

function SectionHeading({ eyebrow, title, text, center }: { eyebrow: string; title: string; text?: string; center?: boolean }) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-lg leading-relaxed text-slate-600">{text}</p>}
    </div>
  );
}

/** Schermata del prodotto incorniciata come una finestra del browser. */
function Screenshot({ src, alt, label, className = '' }: { src: string; alt: string; label: string; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-[0_30px_80px_-20px_rgba(15,23,42,0.35)] ring-1 ring-slate-900/5 ${className}`}>
      <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="ml-3 hidden truncate rounded bg-white px-2 py-0.5 text-[11px] text-slate-400 ring-1 ring-slate-200 sm:block">{label}</span>
      </div>
      <img src={src} alt={alt} loading="lazy" className="block w-full" />
    </div>
  );
}

function PrimaryCta({ children, to = '/accedi?registrati' }: { children: ReactNode; to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
      {children}
    </Link>
  );
}

// ---------- sezioni ----------
function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <Container className="flex h-16 items-center gap-8">
        <Logo />
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Sezioni">
          {NAV.map(([id, label]) => (
            <button key={id} onClick={() => scrollTo(id)} className="text-sm font-medium text-slate-600 transition hover:text-slate-900">{label}</button>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-3 sm:flex">
          <InstallButton className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900" />
          <Link to="/progetti" className="text-sm font-medium text-slate-600 hover:text-slate-900">Editor</Link>
          <span className="h-5 w-px bg-slate-200" />
          <Link to="/accedi" className="text-sm font-medium text-slate-700 hover:text-slate-900">Accedi</Link>
          <Link to="/accedi?registrati" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">Registrati</Link>
        </div>
        <button className="ml-auto rounded-md p-2 text-slate-600 sm:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </Container>
      {open && (
        <div className="border-t border-slate-200 bg-white sm:hidden">
          <Container className="flex flex-col gap-1 py-3">
            {NAV.map(([id, label]) => (
              <button key={id} onClick={() => { setOpen(false); scrollTo(id); }} className="rounded-md px-2 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50">{label}</button>
            ))}
            <InstallButton className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-medium text-indigo-700 hover:bg-slate-50" label="Installa Codium sul dispositivo" />
            <div className="mt-2 flex gap-2">
              <Link to="/accedi" className="flex-1 rounded-lg border border-slate-300 py-2 text-center text-sm font-semibold">Accedi</Link>
              <Link to="/accedi?registrati" className="flex-1 rounded-lg bg-slate-900 py-2 text-center text-sm font-semibold text-white">Registrati</Link>
            </div>
          </Container>
        </div>
      )}
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-slate-50 to-white">
      <div className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.04)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" aria-hidden />
      <Container className="relative pt-16 pb-20 sm:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Per docenti e studenti delle scuole superiori
          </span>
          <h1 className="mt-6 text-4xl leading-[1.1] font-bold tracking-tight text-slate-900 sm:text-6xl">
            Il laboratorio di informatica, <span className="text-indigo-600">direttamente nel browser</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
            Codium è un ambiente di programmazione online per la didattica. Il docente gestisce le proprie classi e condivide il codice
            in tempo reale; gli studenti seguono la lezione dal proprio computer, eseguono i programmi e, quando il docente lo consente, scrivono insieme a lui.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <PrimaryCta>Crea un account gratuito <ArrowRight className="size-4" /></PrimaryCta>
            <button onClick={() => scrollTo('come-funziona')} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50">
              Scopri come funziona
            </button>
          </div>
          <p className="mt-5 text-sm text-slate-500">Accesso con Google o con email · Nessuna installazione obbligatoria · Si può installare come app su PC, Chromebook, tablet e smartphone</p>
        </div>
        <div className="relative mx-auto mt-16 max-w-5xl">
          <Screenshot label="Lezione · 3ª B Informatica" src="./screens/lezione-docente.jpg" alt="Lezione in corso: il docente scrive un programma Python, cinque studenti collegati, chat e terminale" />
        </div>
      </Container>
    </section>
  );
}

function Facts() {
  const facts: [string, string][] = [
    [`${LANGUAGES.length}`, 'linguaggi supportati, da Python a SQL'],
    ['0', 'software da installare sui PC del laboratorio'],
    ['< 1 s', 'perché il codice del docente arrivi agli studenti'],
    ['UE', 'server europei per i dati di classi e lezioni'],
  ];
  return (
    <section className="border-b border-slate-200">
      <Container className="grid grid-cols-2 divide-slate-200 py-10 md:grid-cols-4 md:divide-x">
        {facts.map(([v, l]) => (
          <div key={l} className="px-4 py-3 text-center md:px-8">
            <div className="text-3xl font-bold tracking-tight text-slate-900">{v}</div>
            <div className="mt-1 text-sm text-slate-500">{l}</div>
          </div>
        ))}
      </Container>
    </section>
  );
}

function Features() {
  const items: [typeof MonitorPlay, string, string][] = [
    [MonitorPlay, 'Lezioni in tempo reale', 'Ogni carattere scritto dal docente compare immediatamente sugli schermi della classe, con il cursore e la riga evidenziati.'],
    [Eye, 'Solo visione o interazione', 'Il docente decide in ogni momento se gli studenti possono soltanto guardare o scrivere nello stesso file.'],
    [Crosshair, 'Segui il docente', 'Gli studenti vengono portati automaticamente sul file e sulla riga su cui il docente sta lavorando.'],
    [Terminal, 'Esecuzione nel browser', 'Python, JavaScript, TypeScript e SQL si eseguono sul PC dello studente, con input interattivo e terminale.'],
    [MessageSquare, 'Chat della lezione', 'Le domande arrivano al docente senza interrompere la spiegazione e restano visibili a tutta la classe.'],
    [BookOpen, 'Materiali ed esercizi', 'Codice delle lezioni, esempi e consegne pubblicati nella classe: ogni studente ne apre una copia personale.'],
  ];
  return (
    <section id="funzionalita" className="scroll-mt-16 py-24">
      <Container>
        <SectionHeading eyebrow="Funzionalità" title="Tutto ciò che serve per insegnare a programmare" text="Un editor professionale, lo stesso motore di Visual Studio Code, con gli strumenti pensati per la lezione in aula e a distanza." />
        <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(([Icon, title, text]) => (
            <div key={title}>
              <span className="flex size-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100"><Icon className="size-5" /></span>
              <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-16 rounded-2xl border border-slate-200 bg-slate-50 p-6">
          <div className="text-center text-xs font-semibold tracking-wider text-slate-500 uppercase">Linguaggi disponibili</div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {LANGUAGES.map((l) => (
              <span key={l.id} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                <span className="size-2 rounded-full" style={{ background: l.color }} /> {l.label}
              </span>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

function HowItWorks() {
  const steps: [typeof School, string, string, string, string, string][] = [
    [School, 'Classe · Studenti', 'Crea la classe e iscrivi gli studenti', 'Il docente crea le proprie classi e invita gli studenti via email, oppure proietta il codice o il QR della classe: bastano pochi secondi.', './screens/classe.jpg', 'Pagina della classe con elenco studenti, codice di iscrizione e inviti via email'],
    [MonitorPlay, 'Lezione · vista del docente', 'Avvia la lezione e scrivi il codice', 'Apri un nuovo file o un progetto già pronto e condividilo con la classe. Scegli se gli studenti possono solo guardare o anche scrivere.', './screens/lezione-docente.jpg', 'Editor del docente durante la lezione'],
    [Users, 'Lezione · vista dello studente', 'Gli studenti seguono ed eseguono', 'Gli studenti entrano dalla loro area personale con un clic, vedono il codice comparire in tempo reale e lo eseguono sul proprio PC.', './screens/lezione-studente.jpg', 'Vista dello studente durante la lezione'],
  ];
  return (
    <section id="come-funziona" className="scroll-mt-16 border-y border-slate-200 bg-slate-50 py-24">
      <Container>
        <SectionHeading center eyebrow="Come funziona" title="Una lezione pronta in tre passaggi" />
        <div className="mt-16 space-y-20">
          {steps.map(([Icon, label, title, text, img, alt], i) => (
            <div key={title} className="grid items-center gap-10 lg:grid-cols-[0.9fr_1.1fr]">
              <div className={i % 2 ? 'lg:order-2' : ''}>
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">{i + 1}</span>
                  <Icon className="size-5 text-slate-400" />
                </div>
                <h3 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">{title}</h3>
                <p className="mt-3 leading-relaxed text-slate-600">{text}</p>
              </div>
              <Screenshot label={label} src={img} alt={alt} className={i % 2 ? 'lg:order-1' : ''} />
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

function Audiences() {
  const col = (title: string, subtitle: string, items: string[]) => (
    <div className="rounded-2xl border border-slate-200 bg-white p-8">
      <h3 className="text-xl font-bold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      <ul className="mt-6 space-y-3">
        {items.map((t) => (
          <li key={t} className="flex gap-3 text-sm leading-relaxed text-slate-700">
            <Check className="mt-0.5 size-4 shrink-0 text-indigo-600" /> {t}
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <section className="py-24">
      <Container>
        <SectionHeading center eyebrow="Per chi è" title="Pensato per chi insegna e per chi impara" />
        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {col('Docenti', 'Meno tempo sulla tecnica, più tempo sulla spiegazione', [
            'Classi illimitate, ognuna con il proprio elenco di studenti esportabile',
            'Iscrizione con codice, QR proiettabile o invito via email dal registro',
            'Lezione live con modalità “solo visione” o “interazione” attivabile al volo',
            'Visione dei presenti e del file aperto da ciascuno studente',
            'Pubblicazione di esempi, esercizi e codice delle lezioni nella classe',
          ])}
          {col('Studenti', 'Un ambiente semplice, uguale a scuola e a casa', [
            'Un unico accesso con l’account Google o con l’email',
            'Le lezioni in corso compaiono nell’area personale: si entra con un clic',
            'Il codice del docente si esegue subito, anche quando chiede dati in input',
            'Alla fine della lezione il codice resta: lo si salva e lo si riprende a casa',
            'Errori evidenziati e suggerimenti mentre si scrive, come negli IDE professionali',
          ])}
        </div>
      </Container>
    </section>
  );
}

function Schools() {
  const items: [typeof KeyRound, string, string][] = [
    [KeyRound, 'Ruoli distinti', 'Studente, docente e amministratore (master): ciascuno accede solo alle funzioni e ai dati di sua competenza.'],
    [ClipboardCheck, 'Verifica dei docenti', 'Chi si registra come docente resta in attesa finché un amministratore non ne approva la richiesta.'],
    [UserPlus, 'Autorizzazioni anticipate', 'L’amministratore può abilitare in anticipo le email istituzionali dei docenti e nominare altri amministratori.'],
    [Building2, 'Ogni docente, le sue classi', 'Studenti, lezioni e materiali sono gestiti dal docente titolare; l’amministratore ha una visione d’insieme.'],
  ];
  return (
    <section id="scuole" className="scroll-mt-16 border-y border-slate-200 bg-slate-50 py-24">
      <Container className="grid items-center gap-14 lg:grid-cols-2">
        <div>
          <SectionHeading eyebrow="Per le scuole" title="Adottabile da un intero istituto" text="Un amministratore abilita i docenti dell’istituto; ogni docente gestisce in autonomia le proprie classi. Nessun server da installare, nessuna configurazione dei PC." />
          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {items.map(([Icon, title, text]) => (
              <div key={title}>
                <Icon className="size-5 text-indigo-600" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
        <Screenshot label="Area personale del docente" src="./screens/dashboard-docente.jpg" alt="Area personale del docente con l’elenco delle classi e una lezione in corso" />
      </Container>
    </section>
  );
}

function Security() {
  const items: [typeof Lock, string, string][] = [
    [Lock, 'Accesso protetto', 'Autenticazione tramite Google o email con verifica dell’indirizzo e recupero password.'],
    [ShieldCheck, 'Dati separati per classe', 'Regole di sicurezza applicate sul server: le informazioni di una classe sono visibili solo al docente e ai suoi studenti.'],
    [Server, 'Server in Europa', 'Classi, iscrizioni e materiali sono conservati su infrastruttura Google Cloud in Italia; le lezioni live transitano da server europei.'],
    [Globe, 'Dati essenziali', 'Vengono registrati solo nome, email, scuola e ruolo. I progetti personali restano nel browser dello studente.'],
  ];
  return (
    <section id="sicurezza" className="scroll-mt-16 py-24">
      <Container>
        <SectionHeading center eyebrow="Sicurezza e privacy" title="Progettato per l’uso con studenti" text="La protezione dei dati è parte dell’architettura, non un’aggiunta successiva." />
        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(([Icon, title, text]) => (
            <div key={title} className="rounded-2xl border border-slate-200 p-6">
              <Icon className="size-6 text-indigo-600" />
              <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

function Faq() {
  const qa: [string, string][] = [
    ['Quanto costa?', 'La registrazione è gratuita per docenti e studenti. L’editor si può usare anche senza account.'],
    ['Serve installare qualcosa sui computer del laboratorio?', 'No. Basta un browser aggiornato (Chrome, Edge, Firefox o Safari). Python, JavaScript e SQL vengono eseguiti direttamente nel browser.'],
    ['Come entrano gli studenti in una classe?', 'In tre modi: inserendo il codice della classe nella propria area personale, inquadrando il QR proiettato dal docente oppure accettando automaticamente l’invito ricevuto sull’email indicata dal docente.'],
    ['Gli studenti possono modificare il codice del docente?', 'Solo se il docente attiva la modalità “interazione”. In “solo visione” gli studenti possono leggere, eseguire e copiare il codice, ma non modificarlo: il blocco è applicato anche dal server.'],
    ['Cosa succede al codice alla fine della lezione?', 'Ogni studente conserva il codice della lezione nel proprio browser e può salvarne una copia tra i suoi progetti. Il docente può inoltre pubblicarlo tra i materiali della classe.'],
    ['Chi approva i docenti?', 'Un amministratore (master) della piattaforma, che può approvare le richieste o abilitare in anticipo le email istituzionali dei docenti della scuola.'],
    ['Si può usare senza connessione a internet?', 'Sì, con la modalità aula: il PC del docente fa da server sulla rete locale e gli studenti si collegano con un codice, senza account.'],
  ];
  return (
    <section id="domande" className="scroll-mt-16 border-t border-slate-200 bg-slate-50 py-24">
      <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <SectionHeading eyebrow="Domande frequenti" title="Risposte alle domande più comuni" text="Non trovi quello che cerchi? Prova l’editor senza registrarti oppure crea un account in pochi secondi." />
        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {qa.map(([q, a]) => (
            <details key={q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-slate-900">
                {q}
                <ChevronDown className="size-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="bg-slate-900">
      <Container className="flex flex-col items-start justify-between gap-8 py-16 lg:flex-row lg:items-center">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">Porta la tua classe su Codium</h2>
          <p className="mt-2 max-w-xl text-slate-300">Registrati come docente: dopo la verifica potrai creare le tue classi e tenere la prima lezione in pochi minuti.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/accedi?registrati" className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100">Crea un account <ArrowRight className="size-4" /></Link>
          <Link to="/accedi" className="rounded-lg border border-slate-600 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800">Accedi</Link>
        </div>
      </Container>
    </section>
  );
}

function Footer() {
  const col = (title: string, links: [string, () => void][]) => (
    <div>
      <div className="text-sm font-semibold text-white">{title}</div>
      <ul className="mt-4 space-y-2.5">
        {links.map(([label, fn]) => (
          <li key={label}><button onClick={fn} className="text-sm text-slate-400 hover:text-white">{label}</button></li>
        ))}
      </ul>
    </div>
  );
  const go = (hash: string) => () => { location.hash = hash; };
  return (
    <footer className="border-t border-slate-800 bg-slate-900">
      <Container className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">Ambiente di programmazione online per la didattica dell’informatica nelle scuole.</p>
        </div>
        {col('Prodotto', [['Funzionalità', () => scrollTo('funzionalita')], ['Come funziona', () => scrollTo('come-funziona')], ['Editor senza account', go('/progetti')]])}
        {col('Scuole', [['Per gli istituti', () => scrollTo('scuole')], ['Sicurezza e privacy', () => scrollTo('sicurezza')], ['Domande frequenti', () => scrollTo('domande')]])}
        {col('Account', [['Accedi', go('/accedi')], ['Registrati', go('/accedi?registrati')]])}
      </Container>
      <Container className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 py-6 text-xs text-slate-500">
        <span>© {new Date().getFullYear()} Codium. Tutti i diritti riservati.</span>
        <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Nessuna pubblicità · Nessun tracciamento</span>
      </Container>
    </footer>
  );
}

