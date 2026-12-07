import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './lib/monaco';
import './index.css';
import App from './App';
import { DialogProvider } from './components/dialogs';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <DialogProvider>
        <App />
      </DialogProvider>
    </HashRouter>
  </StrictMode>,
);
