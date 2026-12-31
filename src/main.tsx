import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './styles/aaa-hud.css';
import './styles/feel.css';
import './styles/guns.css';
import { watchForUpdates } from './pwa';
import { initDisplay } from './display';
import { initUiFeel } from './uiFeel';
import { loadFxPresets } from './render/fx/fxPresets';
import { bootAccount, type BootState } from './account';
import { LoginScreen } from './components/AccountScreens';
import { DesktopUpdateWidget } from './components/UpdateButton';

watchForUpdates();
// fullscreen / windowed: saved mode in the PC app, F11 + Alt+Enter everywhere
initDisplay();
// press, sound and heat print of every button
initUiFeel();
// explosion / fire / smoke tuning from public/fx/presets.json (+ FX Editor test values in this browser)
void loadFxPresets();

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
