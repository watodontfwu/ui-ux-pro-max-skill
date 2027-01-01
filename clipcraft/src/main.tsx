import '@fontsource-variable/figtree';
import '@fontsource-variable/gabarito';
import '@fontsource-variable/inter';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/base.css';
import './styles/landing.css';
import './styles/shop.css';
import './styles/studio.css';
import './styles/speech.css';

createRoot(document.getElementById('root')!).render(<App />);
