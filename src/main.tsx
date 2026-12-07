import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { APP_INITIAL } from './core/appbridge';
import { SUBURBAN } from './core/build';

document.documentElement.dataset.theme =
  (APP_INITIAL.dark ??
    (localStorage.getItem('metro2.dark') === 'true' ||
      (localStorage.getItem('metro2.dark') === null &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)))
    ? 'dark'
    : 'light';

// Posters: /?poster=<kind>, or a page of its own under /posters/<kind>/.
const poster = new URLSearchParams(location.search).get('poster') ?? location.pathname.match(/^\/posters\/([a-z0-9-]+)\/?$/)?.[1] ?? null;
// A page left open across a deploy can ask for a code-split chunk of an older build. Deploys keep
// old chunks, but if one is still missing, load the current build once instead of failing.
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (sessionStorage.getItem('metro2.reloaded')) return;
    sessionStorage.setItem('metro2.reloaded', '1');
  } catch { /* storage blocked: reload anyway, once per page */ }
  e.preventDefault();
  location.reload();
});

/** Anything that throws while drawing leaves a way back instead of a blank page. */
class Crash extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error('India Metro crashed', e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash">
        <div className="roundel" />
        <p>Something went wrong.</p>
        <button onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}

const root = ReactDOM.createRoot(document.getElementById('root')!);
if (poster) {
  // Print posters (scripts/poster.sh): loaded only on demand.
  import('./poster/Poster').then(({ Poster }) => root.render(<Poster kind={poster} />));
} else {
  root.render(
    <React.StrictMode>
      <Crash><App /></Crash>
    </React.StrictMode>,
  );
}

// PWA: offline-first after first visit.
if ('serviceWorker' in navigator && !import.meta.env.DEV && !SUBURBAN) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      // look for a new release whenever the app comes back to the front (phones keep it open for
      // days), and hourly while it stays open; the new worker reloads the app into it
      const check = () => { reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 60 * 60 * 1000);
    }).catch(() => {});
  });
}
