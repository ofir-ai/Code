import '../styles/fonts.css';
import '../styles/theme.css';
import { watchDevice } from '../shared/device';
import { App } from './app';

watchDevice();
const root = document.getElementById('app')!;
const app = new App(root);
app.start();

// Test hook: only present when the page is opened with ?debug.
if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __bf: App }).__bf = app;
}
