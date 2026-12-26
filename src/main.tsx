import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import './ui/styles.css';
import { App } from './ui/App';

const drawable = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };

createRoot(document.getElementById('root')!).render(drawable() ? <App /> : (
  <main className="unsupported">
    <h1>Este navegador no puede mostrar la turbina</h1>
    <p>El laboratorio dibuja en 3D con WebGL 2. Actualiza el navegador o activa la aceleración por hardware en sus ajustes, y recarga la página.</p>
  </main>
));
