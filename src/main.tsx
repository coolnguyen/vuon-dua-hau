import { createRoot } from 'react-dom/client';
import { SuikaGame } from './games/suika/SuikaGame';
import './index.css';

createRoot(document.getElementById('root')!).render(<SuikaGame />);
