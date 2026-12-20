import { renderToString } from 'react-dom/server';
import App from './App.jsx';
export { CAFE, SITE_URL, ADDRESS, PHONE_TEL, MIN_PRICE, MAX_PRICE } from './data.js';
export const render = (page, props) => renderToString(<App page={page} props={props} />);
