import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './styles/aaa-hud.css';
import { registerServiceWorker } from './pwa';
import { bootAccount, type BootState } from './account';
import { LoginScreen } from './components/AccountScreens';
import { DesktopUpdateWidget } from './components/UpdateButton';

registerServiceWorker();

/**
 * Hosted build: sign in first, then the player's cloud save is copied into localStorage before
 * the game (which reads its saves from localStorage) is mounted. Dev server: straight to the game.
 */
function Root({ boot }: { boot: BootState }) {
  const [state, setState] = useState(boot);
  if (state.mode === 'login') return <LoginScreen onDone={(user) => setState({ mode: 'user', user })} />;
  return (
    <>
      <App />
      <DesktopUpdateWidget />
    </>
  );
}

const root = createRoot(document.getElementById('root')!);
void bootAccount().then((boot) => root.render(<Root boot={boot} />));
