import { hydrateRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/vietnamese-900.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import '@fontsource/be-vietnam-pro/latin-900.css';
import '@fontsource/mali/vietnamese-500.css';
import '@fontsource/mali/latin-500.css';
import './styles.css';
import App from './App.jsx';

const el = document.getElementById('page-data');
const data = el ? JSON.parse(el.textContent) : { page: '404', props: {} };
hydrateRoot(document.getElementById('root'), <App {...data} />);
