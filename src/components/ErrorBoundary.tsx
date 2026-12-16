import { Component, type ReactNode } from 'react';

/** Mostra l'errore invece di una pagina bianca. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="w-full max-w-lg space-y-3 rounded-xl border border-ide-border bg-ide-side p-6">
          <h1 className="text-lg font-semibold">Si è verificato un errore</h1>
          <p className="text-sm text-ide-muted">Ricarica la pagina. Se il problema continua, invia questo messaggio a chi gestisce Codium.</p>
          <pre className="max-h-48 overflow-auto rounded-md bg-ide-input p-2 text-xs whitespace-pre-wrap text-ide-err">{error.message}</pre>
          <div className="flex gap-2">
            <button className="rounded-md bg-ide-accent px-3 py-1.5 text-sm font-semibold text-ide-accent-fg" onClick={() => location.reload()}>Ricarica</button>
            <a className="rounded-md px-3 py-1.5 text-sm text-ide-muted hover:text-ide-fg" href="./">Pagina iniziale</a>
          </div>
        </div>
      </div>
    );
  }
}
