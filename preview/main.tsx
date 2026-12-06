import { createRoot } from 'react-dom/client';
import App from '../App';
import { demo } from './demo-backend';
import './carouselPointer';

createRoot(document.getElementById('root')!).render(<App demo={demo} />);
