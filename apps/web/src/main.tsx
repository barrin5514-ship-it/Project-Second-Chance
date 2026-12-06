import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AppShell from './shell/AppShell';
import './styles.css';

const container = document.getElementById('root');
if (container === null) throw new Error('Missing #root');

/**
 * One persistent shell per document. It renders the page for the current path
 * (direct loads and deep links work as before), swaps pages in-document for
 * internal links and history, and keeps the single Myra video companion
 * mounted so a live session survives navigation. Routes and their fallbacks
 * live in shell/appRoutes.tsx.
 */
createRoot(container).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
