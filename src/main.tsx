import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './lib/monaco';
import './index.css';
import App from './App';
import { DialogProvider } from './components/dialogs';
import { applyTheme } from './lib/settings';

applyTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <DialogProvider>
        <App />
      </DialogProvider>
    </HashRouter>
  </StrictMode>,
);
