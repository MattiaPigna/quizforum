import { createRoot } from 'react-dom/client';
import './styles.css';
import { applyTheme } from './lib/theme';
import { PlayApp } from './pages/play/PlayApp';
import { ShowApp } from './pages/show/ShowApp';
import { RegiaApp } from './pages/regia/RegiaApp';
import { EditorApp } from './pages/editor/EditorApp';
import { Home } from './pages/Home';

applyTheme();

const page = location.pathname.split('/')[1] || '';
const routes: Record<string, () => React.ReactNode> = {
  play: PlayApp,
  show: ShowApp,
  regia: RegiaApp,
  editor: EditorApp,
};
const Page = routes[page] ?? Home;

createRoot(document.getElementById('root')!).render(<Page />);
