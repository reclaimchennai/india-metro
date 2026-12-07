import React from 'react';
import ReactDOM from 'react-dom/client';
import * as store from './store';
import { useBuilder } from './store';
import { camera } from './camera';
import { Home } from './Home';
import { Editor } from './Editor';
import './builder.css';

/** Metro Builder: /builder — the start screen, or the editor once a map is open. */
const App: React.FC = () => {
  const open = useBuilder((s) => !!s.doc);
  const docId = useBuilder((s) => s.doc?.id);
  return open ? <Editor key={docId} /> : <Home />;
};

if (import.meta.env.DEV || location.search.includes('debug')) Object.assign(window, { __b: store, __cam: camera });

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
