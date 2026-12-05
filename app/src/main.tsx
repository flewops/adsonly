import './sim/ownerEdits';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';

const Router = import.meta.env.VITE_HASH_ROUTER ? HashRouter : BrowserRouter;
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/explore.css';
import './styles/board.css';
import './styles/demo.css';
import './styles/system.css';
import './styles/map-first.css';
import './styles/board-lux.css';
import './styles/luxe.css';
import './styles/product.css';
import './mobile/mobile.css';
import { App } from './App';
import { startReveal } from './reveal';
import { boot } from './api/boot';
import { StoreProvider } from './sim/store';

startReveal();
if (import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}));
void boot().then((store) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <StoreProvider store={store}>
        <Router>
          <App />
        </Router>
      </StoreProvider>
    </StrictMode>,
  ),
);
