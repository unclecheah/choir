import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import { ViewportBackground } from './components/background/ViewportBackground.js';
import { WaitOverlay } from './components/loading-overlay/WaitOverlay.js';
import { AuthClient } from './components/login-modal/AuthClient.js';
import { LoginModal } from './components/login-modal/LoginModal.js';
import { AccountAccessDialog } from './components/login-modal/AccountAccessDialog.js';
import { ThemeCycle } from './components/ThemeCycle.js';
import { DatePicker } from './components/date-picker/DatePicker.js';
import { EventClient } from './features/events/EventClient.js';
import { EventList } from './features/events/EventList.js';
import { EventEditor } from './features/events/editor/EventEditor.js';
import { CombineHymnsDialog } from './features/events/combine/CombineHymnsDialog.js';
import { DeleteEventDialog } from './features/events/DeleteEventDialog.js';
import { CalendarPreview } from './features/events/CalendarPreview.js';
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
const eventDate = new DatePicker(document.getElementById('event-date'));
const eventActions = document.getElementById('event-admin-actions');
const currentUser = document.getElementById('current-user');
const authStatus = document.getElementById('auth-status');
const theme = new ThemeCycle(document.getElementById('cycle-theme'));
const eventClient = new EventClient('/api/index.php?resource=events', refreshSession, client);
const eventList = new EventList({
	list: document.getElementById('choir-events'),
	date: eventDate,
	status: document.getElementById('event-status'),
	client: eventClient,
	waitOverlay,
	onCombine: openCombineHymns,
	onEdit: openEventEditor,
	onDelete: openDeleteEvent,
});
let options = { signUpModes: [] };
let sessionUser;
let eventEditor;
let combineHymns;
let deleteEventDialog;
let calendarPreview;
let config = {};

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
	if (!isAdmin || sessionUser.id !== previousUser?.id) {
		eventEditor?.close();
		combineHymns?.close();
		deleteEventDialog?.close();
		calendarPreview?.close();
	}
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

async function loadSettings() {
	try {
		const response = await fetch('/config.json', { cache: 'no-store', mode: 'same-origin' });
		if (response.ok) config = await response.json() ?? {};
	} catch {
		// The theme and event editor have bundled defaults.
	}
	theme.configure(config.theme);
}

async function loadApp() {
	const [session] = await waitOverlay.run(() => Promise.allSettled([client.state(), background.showRandom(), loadSettings()]));
	if (session.status === 'rejected') {
		showAuthStatus(session.reason.message);
		loginButton.hidden = false;
		login.open();
		return;
	}

	await applySession(session.value);
	if (!openMailLink() && !session.value.user) login.open();
}

async function showSavedEvent(saved) {
	const admin = sessionUser?.id;
	if (sessionUser?.role !== 'admin') return;
	if (Object.hasOwn(saved, 'calendarPreview')) {
		calendarPreview ??= new CalendarPreview();
		await calendarPreview.open(saved.calendarPreview);
	}
	if (sessionUser?.id === admin && sessionUser.role === 'admin') await eventList.showSaved(saved);
}

async function openDeleteEvent(id, signal) {
	if (sessionUser?.role !== 'admin' || !eventDate.reportValidity()) return;
	const admin = sessionUser.id;
	const event = await waitOverlay.run(() => eventClient.snapshot(id, signal));
	if (signal.aborted || sessionUser?.id !== admin || sessionUser.role !== 'admin') return;
	deleteEventDialog ??= new DeleteEventDialog();
	deleteEventDialog.open(event, {
		submit: () => waitOverlay.run(() => eventClient.delete(event, signal)),
		onDeleted: () => !signal.aborted && eventList.afterDeletion(event, true),
		onRefresh: () => !signal.aborted && eventList.afterDeletion(event, false),
	});
}

async function openCombineHymns(id, signal) {
	if (sessionUser?.role !== 'admin') return;
	const admin = sessionUser.id;
	const { event, books } = await waitOverlay.run(() => eventClient.editorData(id, signal));
	if (signal.aborted || sessionUser?.id !== admin || sessionUser.role !== 'admin') return;
	combineHymns ??= new CombineHymnsDialog(config);
	combineHymns.open(event, books, {
		submit: draft => waitOverlay.run(() => eventClient.combine(id, draft, signal)),
		onCombined: result => !signal.aborted && eventList.showCombined(result),
	});
}

async function openEventEditor(id = null, signal) {
	if (sessionUser?.role !== 'admin' || (id === null && !eventDate.reportValidity())) return;
	const admin = sessionUser.id;
	const { event, books } = await waitOverlay.run(() => eventClient.editorData(id, signal));
	if (signal?.aborted || sessionUser?.id !== admin || sessionUser.role !== 'admin') return;
	eventEditor ??= new EventEditor(config, {
		calendarLink: (id, signal) => eventClient.calendarLink(id, signal),
		save: draft => waitOverlay.run(() => eventClient.save(draft)),
		onSaved: showSavedEvent,
	});
	eventEditor.open({ date: eventDate.date, ...event, books });
}

loginButton.addEventListener('click', () => login.open());
addEventButton.addEventListener('click', async () => {
	const admin = sessionUser?.id;
	showAuthStatus();
	try {
		await openEventEditor();
	} catch (error) {
		if (sessionUser?.id === admin) showAuthStatus(error.message);
	}
});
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
