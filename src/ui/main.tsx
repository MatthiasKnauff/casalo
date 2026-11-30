// Einstieg der Oberfläche: Stil laden, Portal einhängen, Service Worker anmelden.
import { render } from 'solid-js/web';
import { App } from './App';
import { Eigentuemerportal } from './portal';
import './stil.css';

// /portal: das Eigentümerportal (eigene Anmeldung per E-Mail-Link) – sonst Casalo selbst
render(() => (location.pathname.startsWith('/portal') ? <Eigentuemerportal /> : <App />), document.getElementById('app')!);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}
