/* Sentry must be imported FIRST so it can capture errors from any later module. */
import './sentry';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import App from './App';
import { AppProvider } from './lib/app-context';
import { LiveData } from './lib/live';
import { initSentry } from './lib/sentry';

initSentry();
LiveData.start();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>
);