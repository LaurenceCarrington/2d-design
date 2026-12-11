// Starts the editor and restores an opted-in local workspace when available.
import { mountEditor } from './editor';
import '../styles/app.css';

const app = document.querySelector<HTMLElement>('#app');
if (!app) {
  throw new Error('Application root not found');
}

const dispose = mountEditor(app);
// Vite replaces this module during development without duplicating listeners.
if (import.meta.hot) import.meta.hot.dispose(dispose);
