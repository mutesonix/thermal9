import { createRoot } from 'react-dom/client';
import { FxEditor } from './FxEditor';
import '../fonts.css';

// Standalone FX Editor entry (fx-editor.html). No sign-in, no menus: just the FX preview + presets.
createRoot(document.getElementById('root')!).render(<FxEditor />);
