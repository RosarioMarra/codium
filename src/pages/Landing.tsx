import { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowRight, Eye, Pencil, Users, School, Play, Zap, ShieldCheck, BookOpen, MonitorPlay, KeyRound, ClipboardList, GraduationCap, Laptop, Sparkles, CheckCircle2,
} from 'lucide-react';
import TopBar from '../components/TopBar';
import { useAuth } from '../lib/auth';
import { LANGUAGES } from '../lib/languages';
import { Spinner } from '../components/ui';
import { getAula } from '../lib/aula';

export default function Landing() {
  const { user, profile, loading } = useAuth();
  useEffect(() => {
    document.title = 'Codium — Programmare insieme, in classe e a casa';
  }, []);
  // in modalità aula (rete locale) si va subito all'editor con il codice della lezione
  if (getAula().aula) return <Navigate to="/progetti" replace />;
  if (loading) return <Spinner />;
  if (user && profile) return <Navigate to="/dashboard" replace />;
  if (user && !profile) return <Navigate to="/benvenuto" replace />;

  return (
    <div className="h-full overflow-auto bg-ide-bg">
      <TopBar />

      {/* HERO */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-0 opacity-70" aria-hidden>
          <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-indigo-600/25 via-violet-600/20 to-sky-500/20 blur-3xl" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pt-16 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-ide-border bg-ide-raised/70 px-3 py-1 text-xs font-medium text-ide-muted">
              <Sparkles className="size-3.5 text-ide-accent" /> Pensato per le scuole
            </span>
            <h1 className="mt-5 text-4xl leading-[1.1] font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              La classe che <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-sky-400 bg-clip-text text-transparent">programma insieme</span>, in tempo reale.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ide-muted">
              Codium è un ambiente di programmazione online per docenti e studenti. Il docente crea le classi, apre un file e lo condivide:
              gli studenti vedono il codice comparire sul loro schermo mentre viene scritto e, quando il docente lo decide, possono scrivere anche loro.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/accedi?registrati" className="inline-flex items-center gap-2 rounded-lg bg-ide-accent px-5 py-3 font-semibold text-ide-accent-fg shadow-lg shadow-indigo-500/25 transition hover:brightness-110">
                Inizia gratis <ArrowRight className="size-4" />
              </Link>
              <Link to="/accedi" className="inline-flex items-center gap-2 rounded-lg border border-ide-border bg-ide-raised px-5 py-3 font-semibold transition hover:bg-ide-hover">
                Ho già un account
              </Link>
              <Link to="/progetti" className="inline-flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-medium text-ide-muted hover:text-ide-fg">
                Prova l’editor senza account
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ide-muted">
              {['Accesso con Google o email', 'Nulla da installare', 'Funziona su ogni PC della scuola'].map((t) => (
                <span key={t} className="flex items-center gap-1.5"><CheckCircle2 className="size-4 text-ide-ok" /> {t}</span>
              ))}
            </div>
          </div>
          <HeroMock />
        </div>
      </section>

      {/* COME FUNZIONA */}
      <section className="border-y border-ide-border bg-ide-side/60">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <SectionTitle kicker="Come funziona" title="Dalla prima lezione al primo programma, in tre passi" />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              [School, '1. Crea la classe', 'Il docente crea le sue classi (es. “3ª B Informatica”) e invita gli studenti via email oppure con un codice o un QR da proiettare.'],
              [MonitorPlay, '2. Avvia la lezione', 'Apri un file in Python, JavaScript, SQL o HTML e condividilo con la classe. Ogni tasto che premi appare sugli schermi degli studenti.'],
              [Pencil, '3. Decidi chi scrive', 'In “solo visione” gli studenti seguono e possono eseguire il codice. In “interazione” scrivono con te, come in un documento condiviso.'],
            ].map(([Icon, title, text]) => {
              const I = Icon as typeof School;
              return (
                <div key={title as string} className="rounded-2xl border border-ide-border bg-ide-bg p-6">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-ide-accent/15 text-ide-accent"><I className="size-5" /></span>
                  <h3 className="mt-4 text-lg font-semibold">{title as string}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ide-muted">{text as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* DOCENTI / STUDENTI */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid gap-6 lg:grid-cols-2">
          <AudienceCard
            icon={<GraduationCap className="size-6" />}
            title="Per i docenti"
            color="from-indigo-500 to-violet-600"
            items={[
              'Classi illimitate, ognuna con il suo elenco di studenti',
              'Iscrizione con codice, QR proiettabile o invito per email',
              'Lezione live: “solo visione” o “interazione” con un clic',
              'Gli studenti seguono automaticamente file e riga su cui lavori',
              'Materiali ed esercizi pubblicati nella classe, sempre disponibili',
              'Chat della lezione per domande senza interrompere',
            ]}
          />
          <AudienceCard
            icon={<Laptop className="size-6" />}
            title="Per gli studenti"
            color="from-emerald-500 to-teal-600"
            items={[
              'Un solo accesso, con Google o con la propria email',
              'Le lezioni in corso compaiono nell’area personale: si entra con un clic',
              'Il codice del docente si può eseguire subito, anche con input',
              'A fine lezione il codice resta: si salva una copia e si continua a casa',
              'Editor professionale: suggerimenti, errori evidenziati, terminale',
              'Nessuna installazione, funziona anche su Chromebook',
            ]}
          />
        </div>
      </section>

      {/* LINGUAGGI */}
      <section className="border-y border-ide-border bg-ide-side/60">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <SectionTitle kicker="Linguaggi" title="Si scrive e si esegue direttamente nel browser" />
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            {LANGUAGES.map((l) => (
              <span key={l.id} className="flex items-center gap-2 rounded-xl border border-ide-border bg-ide-bg px-3 py-2 text-sm font-medium">
                <span className="flex size-7 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white" style={{ background: l.color }}>{l.short}</span>
                {l.label}
              </span>
            ))}
          </div>
          <div className="mt-12 grid gap-6 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[
              [Zap, 'Esecuzione istantanea', 'Python, JavaScript, TypeScript e SQL girano sul PC dello studente, senza server.'],
              [Play, 'Programmi interattivi', 'input() funziona davvero: il terminale chiede e il programma aspetta la risposta.'],
              [BookOpen, 'Anteprima web live', 'HTML, CSS e JavaScript con anteprima che si aggiorna mentre scrivi.'],
              [ShieldCheck, 'Dati al sicuro', 'Ogni classe è visibile solo al suo docente e ai suoi studenti, grazie a regole di accesso sul server.'],
            ].map(([Icon, title, text]) => {
              const I = Icon as typeof Zap;
              return (
                <div key={title as string}>
                  <I className="size-5 text-ide-accent" />
                  <div className="mt-2 font-semibold">{title as string}</div>
                  <p className="mt-1 text-ide-muted">{text as string}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PER LE SCUOLE */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <SectionTitle kicker="Per le scuole" title="Un amministratore, tanti docenti, nessuna confusione" left />
            <p className="mt-4 leading-relaxed text-ide-muted">
              Chiunque può registrarsi come studente. Chi si registra come docente viene verificato da un amministratore (master) prima di poter creare classi.
              Il master può anche autorizzare in anticipo le email dei docenti della propria scuola e nominare altri master.
            </p>
          </div>
          <div className="space-y-3">
            {[
              [KeyRound, 'Ruoli chiari', 'Studente, docente e master: ognuno vede solo ciò che gli spetta.'],
              [ClipboardList, 'Verifica dei docenti', 'Le richieste dei nuovi docenti arrivano al master, che le approva o le rifiuta.'],
              [Users, 'Ogni docente gestisce le sue classi', 'Studenti, inviti, lezioni e materiali restano nelle mani di chi insegna.'],
            ].map(([Icon, title, text]) => {
              const I = Icon as typeof KeyRound;
              return (
                <div key={title as string} className="flex gap-4 rounded-2xl border border-ide-border bg-ide-side p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ide-accent/15 text-ide-accent"><I className="size-5" /></span>
                  <div>
                    <div className="font-semibold">{title as string}</div>
                    <p className="text-sm text-ide-muted">{text as string}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-600 p-10 text-center text-white shadow-2xl sm:p-14">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Pronto per la prossima lezione?</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/80">Crea il tuo account in pochi secondi. Se sei un docente, la tua richiesta verrà verificata dall’amministratore della piattaforma.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/accedi?registrati" className="rounded-lg bg-white px-6 py-3 font-semibold text-indigo-700 hover:bg-white/90">Registrati</Link>
            <Link to="/accedi" className="rounded-lg border border-white/40 px-6 py-3 font-semibold text-white hover:bg-white/10">Accedi</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-ide-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-sm text-ide-dim">
          <span>© {new Date().getFullYear()} Codium · Ambiente di programmazione per la scuola</span>
          <Link to="/progetti" className="hover:text-ide-fg">Apri l’editor</Link>
        </div>
      </footer>
    </div>
  );
}

function SectionTitle({ kicker, title, left }: { kicker: string; title: string; left?: boolean }) {
  return (
    <div className={left ? '' : 'text-center'}>
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-ide-accent">{kicker}</div>
      <h2 className="mt-2 text-3xl font-bold tracking-tight">{title}</h2>
    </div>
  );
}

function AudienceCard({ icon, title, color, items }: { icon: React.ReactNode; title: string; color: string; items: string[] }) {
  return (
    <div className="rounded-3xl border border-ide-border bg-ide-side p-8">
      <span className={`flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white ${color}`}>{icon}</span>
      <h3 className="mt-5 text-2xl font-bold">{title}</h3>
      <ul className="mt-5 space-y-3">
        {items.map((t) => (
          <li key={t} className="flex gap-2.5 text-sm leading-relaxed text-ide-muted"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ide-ok" /> {t}</li>
        ))}
      </ul>
    </div>
  );
}

/** Finta finestra della lezione (solo grafica). */
function HeroMock() {
  const lines: [string, string][] = [
    ['#c084fc', 'def media(voti):'],
    ['#94a3b8', '    """Calcola la media dei voti"""'],
    ['#e2e8f0', '    return sum(voti) / len(voti)'],
    ['#e2e8f0', ''],
    ['#e2e8f0', 'voti = [7, 8, 6.5, 9]'],
    ['#38bdf8', 'print(f"Media: {media(voti):.2f}")'],
  ];
  return (
    <div className="relative" aria-hidden>
      <div className="overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0f1117] shadow-2xl shadow-indigo-950/40">
        <div className="flex items-center gap-2 border-b border-slate-800 bg-[#0b0d12] px-4 py-2.5">
          <span className="size-3 rounded-full bg-red-400/80" /><span className="size-3 rounded-full bg-amber-400/80" /><span className="size-3 rounded-full bg-emerald-400/80" />
          <span className="ml-3 rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">media.py</span>
          <span className="ml-auto flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" /> LIVE · 3ª B
          </span>
        </div>
        <div className="grid grid-cols-[1fr_150px]">
          <pre className="overflow-hidden p-4 font-mono text-[13px] leading-6">
            {lines.map(([c, t], i) => (
              <div key={i} className="flex">
                <span className="w-7 shrink-0 text-right text-slate-600 select-none">{i + 1}</span>
                <span className="pl-4" style={{ color: c }}>{t}{i === 5 && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-indigo-400" />}</span>
              </div>
            ))}
          </pre>
          <div className="space-y-2 border-l border-slate-800 p-3 text-[11px] text-slate-300">
            <div className="font-semibold tracking-wider text-slate-500 uppercase">Presenti · 24</div>
            {[['Prof. Bianchi', '#818cf8'], ['Giulia R.', '#34d399'], ['Marco T.', '#fb923c'], ['Sara L.', '#f472b6']].map(([n, c]) => (
              <div key={n} className="flex items-center gap-1.5">
                <span className="flex size-5 items-center justify-center rounded-full text-[9px] font-bold text-white" style={{ background: c }}>{n[0]}</span>
                <span className="truncate">{n}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-slate-800 bg-[#0b0d12] px-4 py-3 font-mono text-[12px]">
          <span className="text-slate-500">$ python media.py</span>
          <div className="text-emerald-400">Media: 7.62</div>
        </div>
      </div>
      <div className="absolute -bottom-5 -left-4 flex items-center gap-2 rounded-xl border border-ide-border bg-ide-raised px-3 py-2 text-xs font-medium shadow-xl sm:-left-8">
        <Eye className="size-4 text-ide-accent" /> Solo visione
        <span className="mx-1 h-4 w-px bg-ide-border" />
        <Pencil className="size-4 text-ide-dim" /> <span className="text-ide-dim">Interazione</span>
      </div>
    </div>
  );
}
