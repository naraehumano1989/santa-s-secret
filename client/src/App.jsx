import { useEffect, useState } from 'react';
import Home from './pages/Home.jsx';
import Join from './pages/Join.jsx';
import Admin from './pages/Admin.jsx';
import Me from './pages/Me.jsx';
import { isConfigured } from './api.js';

// Router por hash (#/ruta): GitHub Pages no sabe redirigir rutas a index.html.
const currentRoute = () => window.location.hash.replace(/^#/, '') || '/';

export const navigate = (to) => {
  window.location.hash = to;
};

function useRoute() {
  const [route, setRoute] = useState(currentRoute());
  useEffect(() => {
    const on = () => {
      setRoute(currentRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export default function App() {
  const route = useRoute();
  const [, section, param, extra] = route.split('/');

  let page;
  if (!isConfigured)
    page = (
      <main className="card">
        <h1>Falta configurar Supabase</h1>
        <p className="muted">
          Cargá las variables <code>SUPABASE_URL</code> y <code>SUPABASE_PUBLISHABLE_KEY</code> en GitHub (Settings →
          Secrets and variables → Actions → Variables) y volvé a correr el workflow de Pages. En local, usá{' '}
          <code>client/.env.local</code>.
        </p>
      </main>
    );
  else if (section === 'g' && param) page = <Join groupId={param} />;
  else if (section === 'admin' && param) page = <Admin adminToken={param} />;
  else if (section === 'p' && param) page = <Me token={param} isNew={extra === 'nuevo'} />;
  else page = <Home />;

  return (
    <div className="wrap">
      <header className="brand">
        <a href="#/" className="brand-link">
          <span className="logo">🎁</span>
          <span>Niñ@ Bueno Invisible</span>
        </a>
      </header>
      {page}
      <footer className="foot">Hecho con 🎄 para regalar sin spoilers</footer>
    </div>
  );
}
