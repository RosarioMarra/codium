import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './lib/monaco';
import './index.css';
import App from './App';
import { DialogProvider } from './components/dialogs';
import { applyTheme } from './lib/settings';
import { loadAulaConfig } from './lib/aula';

applyTheme();

// Monaco annulla richieste interne quando si cambia file: non sono errori reali
window.addEventListener('unhandledrejection', (e) => {
  if ((e.reason as Error | undefined)?.name === 'Canceled' || (e.reason as Error | undefined)?.message === 'Canceled') e.preventDefault();
});

void loadAulaConfig().then(() =>
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <DialogProvider>
        <App />
      </DialogProvider>
    </HashRouter>
  </StrictMode>,
  ),
);
