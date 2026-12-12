import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import { ViewportBackground } from './components/background/ViewportBackground.js';
import { WaitOverlay } from './components/loading-overlay/WaitOverlay.js';
import { AuthClient } from './components/login-modal/AuthClient.js';
import { LoginModal } from './components/login-modal/LoginModal.js';
import { AccountAccessDialog } from './components/login-modal/AccountAccessDialog.js';
import './styles/auth-bar.css';

const logoUrl = '/images/uc-marble-sm.png';
const waitOverlay = new WaitOverlay({ logoUrl });
const background = new ViewportBackground(document.getElementById('viewport-background'));
const client = new AuthClient('/api/index.php?resource=auth');
const header = document.getElementById('auth-bar');
const loginButton = document.getElementById('open-login');
const logoutButton = document.getElementById('logout');
const manageButton = document.getElementById('manage-access');
const currentUser = document.getElementById('current-user');
const authStatus = document.getElementById('auth-status');
let options = { signUpModes: [] };

const login = new LoginModal({
	client,
	waitOverlay,
	logoUrl,
	title: 'Christus Dominus Choir',
	onSignIn: applySession,
});
const access = new AccountAccessDialog({ client, waitOverlay });

function showAuthStatus(message = '') {
	authStatus.textContent = message;
	authStatus.hidden = !message;
}

async function applySession(state) {
	let fade;
	if (!state.user && !header.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		header.inert = true;
		const opacity = window.getComputedStyle(header).opacity;
		fade = header.animate({ opacity: [opacity, 0] }, { duration: 160, easing: 'ease-in', fill: 'forwards' });
		try {
			await fade.finished;
		} catch {
			// Apply the signed-out state even if the fade is cancelled.
		}
	}

	options = state.options;
	login.setOptions(options);
	header.hidden = !state.user;
	fade?.cancel();
	header.inert = false;
	currentUser.textContent = state.user?.displayName ?? '';
	currentUser.hidden = !state.user;
	loginButton.hidden = Boolean(state.user);
	logoutButton.hidden = !state.user;
	manageButton.hidden = state.user?.role !== 'admin' || !options.signUpModes.length;
	showAuthStatus();
}

function openMailLink() {
	const url = new URL(window.location.href);
	const link = new URLSearchParams(url.hash.slice(1));
	const action = link.get('auth');
	const token = link.get('token') ?? '';
	if (!['verify', 'reset', 'invite'].includes(action) || !/^[a-f0-9]{64}$/.test(token)) return false;
	url.hash = '';
	window.history.replaceState(window.history.state, '', url);
	login.open(action, token);
	return true;
}

async function loadApp() {
	const [session] = await waitOverlay.run(() => Promise.allSettled([client.state(), background.showRandom()]));
	if (session.status === 'rejected') {
		showAuthStatus(session.reason.message);
		loginButton.hidden = false;
		login.open();
		return;
	}

	await applySession(session.value);
	if (!openMailLink() && !session.value.user) login.open();
}

loginButton.addEventListener('click', () => login.open());
manageButton.addEventListener('click', () => void access.open(options));
logoutButton.addEventListener('click', async () => {
	try {
		await applySession(await waitOverlay.run(() => client.submit('logout')));
		login.open('login');
	} catch (error) {
		showAuthStatus(error.message);
	}
});

void loadApp();
