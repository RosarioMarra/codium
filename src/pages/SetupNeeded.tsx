export default function SetupNeeded() {
  return (
    <div className="mx-auto max-w-xl p-10 text-zinc-300">
      <h1 className="mb-4 text-2xl font-bold text-white">Configurazione richiesta</h1>
      <p className="mb-3">Crea un file <code className="rounded bg-zinc-800 px-1">.env</code> nella radice del progetto con:</p>
      <pre className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 text-sm">{`VITE_SUPABASE_URL=https://<progetto>.supabase.co
VITE_SUPABASE_ANON_KEY=<chiave pubblicabile>
VITE_PISTON_URL=http://localhost:2000/api/v2`}</pre>
      <p className="mt-3 text-sm text-zinc-500">Poi riavvia <code>npm run dev</code>. Istruzioni complete nel README.</p>
    </div>
  );
}
