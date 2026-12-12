import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import { ViewportBackground } from './components/background/ViewportBackground.js';

const background = new ViewportBackground(document.getElementById('viewport-background'));
void background.showRandom();
