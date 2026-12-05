import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './i18n';
import './index.css';
import { applyTheme } from './lib/theme';
import { useSettingsStore } from './store/useSettingsStore';

// Defaults first (no flash); the saved theme and language apply once loaded.
applyTheme('system');
void useSettingsStore.getState().init();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
