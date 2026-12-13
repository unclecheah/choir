import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import { ViewportBackground } from './components/background/ViewportBackground.js';
import { WaitOverlay } from './components/loading-overlay/WaitOverlay.js';
import { AuthClient } from './components/login-modal/AuthClient.js';
import { LoginModal } from './components/login-modal/LoginModal.js';
import { AccountAccessDialog } from './components/login-modal/AccountAccessDialog.js';
import { ThemeCycle } from './components/ThemeCycle.js';
import { EventClient } from './features/events/EventClient.js';
import { EventList } from './features/events/EventList.js';
import './styles/auth-bar.css';

const logoUrl = '/images/uc-marble-sm.png';
const waitOverlay = new WaitOverlay({ logoUrl });
const background = new ViewportBackground(document.getElementById('viewport-background'));
const client = new AuthClient('/api/index.php?resource=auth');
const page = document.getElementById('choir-page');
const loginButton = document.getElementById('open-login');
const logoutButton = document.getElementById('logout');
const manageButton = document.getElementById('manage-access');
const addEventButton = document.getElementById('add-event');
const eventActions = document.getElementById('event-admin-actions');
const currentUser = document.getElementById('current-user');
const authStatus = document.getElementById('auth-status');
const theme = new ThemeCycle(document.getElementById('cycle-theme'));
const eventList = new EventList({
	list: document.getElementById('choir-events'),
	date: document.getElementById('event-date'),
	status: document.getElementById('event-status'),
	client: new EventClient('/api/index.php?resource=events', refreshSession),
	waitOverlay,
});
let options = { signUpModes: [] };
let sessionUser;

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
	if (!state.user && !page.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		page.inert = true;
		const opacity = window.getComputedStyle(page).opacity;
		fade = page.animate({ opacity: [opacity, 0] }, { duration: 160, easing: 'ease-in', fill: 'forwards' });
		try {
			await fade.finished;
		} catch {
			// Apply the signed-out state even if the fade is cancelled.
		}
	}

	options = state.options;
	login.setOptions(options);
	page.hidden = !state.user;
	fade?.cancel();
	page.inert = false;
	currentUser.textContent = state.user?.displayName ?? '';
	currentUser.hidden = !state.user;
	loginButton.hidden = Boolean(state.user);
	logoutButton.hidden = !state.user;
	const isAdmin = state.user?.role === 'admin';
	addEventButton.hidden = !isAdmin;
	manageButton.hidden = !isAdmin || !options.signUpModes.length;
	showAuthStatus();
	const previousUser = sessionUser;
	sessionUser = state.user;
	if (!state.user) {
		eventList.clear();
	} else if (sessionUser.id !== previousUser?.id || sessionUser.role !== previousUser?.role) {
		void eventList.start(isAdmin ? eventActions : null);
	}
}

async function refreshSession() {
	const previousUser = sessionUser;
	const session = await client.state();
	await applySession(session);
	if (!session.user) login.open('login');
	return Boolean(session.user && previousUser?.id === session.user.id && previousUser?.role === session.user.role);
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
	const [session] = await waitOverlay.run(() => Promise.allSettled([client.state(), background.showRandom(), theme.load()]));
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

document.getElementById('copyright-year').textContent = new Intl.DateTimeFormat('en-SG', {
	timeZone: 'Asia/Singapore', year: 'numeric',
}).format();
void loadApp();
