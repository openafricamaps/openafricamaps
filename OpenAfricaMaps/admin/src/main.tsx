import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { LANG } from './lib/i18n';
import { applyTheme } from './lib/theme';

document.documentElement.lang = LANG;
applyTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
