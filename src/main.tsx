import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './index.css';
import App from './App';
import { DialogProvider } from './components/dialogs';
import { applyTheme } from './lib/settings';
import { loadAulaConfig } from './lib/aula';
import { AuthProvider } from './lib/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initPwa } from './lib/pwa';

applyTheme();
initPwa();

// Monaco annulla richieste interne quando si cambia file: non sono errori reali
window.addEventListener('unhandledrejection', (e) => {
  if ((e.reason as Error | undefined)?.name === 'Canceled' || (e.reason as Error | undefined)?.message === 'Canceled') e.preventDefault();
});

sessionStorage.removeItem('codium:boot-reload');

void loadAulaConfig().then(() =>
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <ErrorBoundary>
        <AuthProvider>
          <DialogProvider>
            <App />
          </DialogProvider>
        </AuthProvider>
      </ErrorBoundary>
    </HashRouter>
  </StrictMode>,
  ),
);
