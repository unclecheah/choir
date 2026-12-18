import Collapse from 'bootstrap/js/dist/collapse.js';
import { EventDetails } from './EventDetails.js';
import { ScorePreview } from './editor/ScorePreview.js';
import { CalendarWarning } from './CalendarWarning.js';
import { singaporeToday } from '../../components/date-picker/date.js';
import './event-list.css';

const timeZone = 'Asia/Singapore';
const eventDate = new Intl.DateTimeFormat('en-SG', { timeZone, day: 'numeric', month: 'short', year: 'numeric' });
const eventTime = new Intl.DateTimeFormat('en-SG', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true });

export class EventList {
	#list;
	#date;
	#status;
	#client;
	#wait;
	#details = new EventDetails();
	#preview;
	#adminActions;
	#actionsByName;
	#requests;
	#savedId = null;
	#deletion = null;
	#calendarWarning;

	constructor({ list, date, status, client, waitOverlay, onCombine, onEdit, onDelete }) {
		this.#list = list;
		this.#preview = new ScorePreview(document.body, list);
		this.#date = date;
		this.#status = status;
		this.#client = client;
		this.#wait = waitOverlay;
		this.#calendarWarning = new CalendarWarning(recreate => {
			const { signal } = this.#requests;
			return this.#wait.run(() => this.#client.syncCalendar(this.#savedId, signal, recreate));
		});
		this.#actionsByName = { combine: onCombine, edit: onEdit, delete: onDelete };
		date.input.addEventListener('change', () => this.#load());
		status.querySelector('button').addEventListener('click', () => this.#load(this.#savedId, undefined, this.#deletion));
	}

	start(adminActions = null) {
		this.#adminActions = adminActions;
		this.#date.setValue(singaporeToday());
		return this.#load();
	}

	showSaved({ date, id, calendarWarning = null }) {
		this.#date.setValue(date);
		return this.#load(id, calendarWarning);
	}

	async showCombined({ id, part, pages, replaced }) {
		const body = this.#list.querySelector(`#choir-event-${id} .choir-event__body`);
		if (!body || !this.#adminActions) return;
		const { signal } = this.#requests;
		this.#preview.clear();
		await this.#loadDetail(id, body, signal);
		if (signal.aborted) return;
		const message = document.createElement('p');
		message.className = 'score-result alert alert-success';
		message.setAttribute('role', 'status');
		message.tabIndex = -1;
		const label = part === 'V' ? 'Vocal' : 'Musician';
		message.textContent = `${label} score ${replaced ? 'replaced' : 'created'} · ${pages} ${pages === 1 ? 'page' : 'pages'}`;
		// Tab from the result to the refreshed files, including on a narrow screen.
		const files = body.querySelector('.event-files');
		if (files) files.before(message);
		else body.prepend(message);
		message.focus({ preventScroll: true });
		message.scrollIntoView({ block: 'nearest' });
	}

	afterDeletion({ id, date, time }, confirmed) {
		return this.#load(null, null, { id, start: `${date}T${time}`, confirmed });
	}

	#neighbour(events, { id, start }) {
		// Match the server's Singapore wall time and ID ordering, including simultaneous events.
		return events.find(event => event.id === id) ?? events.find(event => {
			const local = event.startsAt.slice(0, 19);
			return local > start || (local === start && event.id > id);
		}) ?? events.at(-1);
	}

	clear(keepWarning = false) {
		this.#preview.clear();
		this.#requests?.abort();
		this.#deletion = null;
		if (!keepWarning) this.#calendarWarning.close();
		for (const panel of this.#list.querySelectorAll('.accordion-collapse')) {
			for (const player of panel.querySelectorAll('audio')) player.pause();
			const collapse = Collapse.getInstance(panel);
			if (panel.classList.contains('collapsing')) {
				const finished = panel.hasAttribute('data-opening') ? 'shown.bs.collapse' : 'hidden.bs.collapse';
				panel.addEventListener(finished, () => collapse.dispose(), { once: true });
			} else {
				collapse?.dispose();
			}
		}
		this.#list.replaceChildren();
		this.#setStatus();
	}

	#setStatus(message = '', retry = false) {
		this.#status.querySelector('p').textContent = message;
		this.#status.querySelector('button').hidden = !retry;
		this.#status.hidden = !message;
	}

	async #load(savedId = null, warning, deletion = null) {
		const from = this.#date.date;
		if (!from) return;
		this.clear(savedId !== null && savedId === this.#savedId && warning === undefined);
		if (warning !== undefined) this.#calendarWarning.show(warning);
		this.#savedId = savedId;
		this.#deletion = deletion;
		this.#requests = new AbortController();
		const { signal } = this.#requests;
		try {
			await this.#wait.run(async () => {
				const { events } = await this.#client.list(from, signal, savedId);
				if (signal.aborted) return;
				if (savedId !== null && !events.some(event => event.id === savedId)) {
					this.#setStatus('Event saved, but it is no longer listed on this date.', true);
					return;
				}
				if (!events.length) {
					this.#setStatus('No events on or after this date.');
					return;
				}
				this.#list.append(...events.map(event => this.#card(event, signal)));
				const focusId = deletion ? this.#neighbour(events, deletion).id : savedId;
				const panel = this.#list.querySelector(focusId === null ? '.accordion-collapse' : `#choir-event-${focusId}`);
				if (focusId !== null) {
					panel.addEventListener('shown.bs.collapse', () => {
						if (signal.aborted) return;
						const button = panel.previousElementSibling.querySelector('button');
						button.focus({ preventScroll: true });
						panel.parentElement.scrollIntoView({ block: 'nearest' });
					}, { once: true });
				}
				Collapse.getOrCreateInstance(panel, { toggle: false }).show();
			});
		} catch (error) {
			const prefix = deletion?.confirmed ? 'Event deleted. ' : savedId !== null ? 'Event saved. ' : '';
			if (!signal.aborted) this.#setStatus(prefix + error.message, true);
		}
		if (deletion && !signal.aborted && !this.#status.hidden) {
			this.#status.querySelector('p').focus();
		}
	}

	#card(event, signal) {
		const section = document.createElement('section');
		section.className = 'accordion-item choir-event';
		section.innerHTML = `
			<h2 class="accordion-header">
				<button type="button" class="accordion-button collapsed choir-event__button" data-bs-toggle="collapse" aria-expanded="false">
					<span class="choir-event__colour" aria-hidden="true"></span>
					<span class="choir-event__heading"><span></span><time></time></span>
				</button>
			</h2>
			<div class="accordion-collapse collapse choir-event__panel">
				<div class="accordion-body choir-event__body"></div>
			</div>`;
		const button = section.querySelector('button');
		const panel = section.querySelector('.accordion-collapse');
		const body = panel.querySelector('.accordion-body');
		panel.id = `choir-event-${event.id}`;
		panel.dataset.bsParent = `#${this.#list.id}`;
		button.dataset.bsTarget = `#${panel.id}`;
		button.setAttribute('aria-controls', panel.id);
		button.title = `Event ID: ${event.id}`;
		section.querySelector('.choir-event__colour').style.backgroundColor = event.colour;
		section.querySelector('.choir-event__heading > span').textContent = event.title || 'Untitled event';
		const time = section.querySelector('time');
		const date = new Date(event.startsAt);
		time.dateTime = event.startsAt;
		time.textContent = `${eventDate.format(date)} · ${eventTime.format(date)}`;
		let openingWithDetails = false;
		panel.addEventListener('show.bs.collapse', opening => {
			if (openingWithDetails) {
				panel.setAttribute('data-opening', '');
				return;
			}
			opening.preventDefault();
			void this.#loadDetail(event.id, body, signal, () => {
				openingWithDetails = true;
				try {
					Collapse.getInstance(panel).show();
				} finally {
					openingWithDetails = false;
				}
			});
		});
		panel.addEventListener('hide.bs.collapse', () => {
			this.#preview.clear();
			panel.removeAttribute('data-opening');
			for (const player of panel.querySelectorAll('audio')) player.pause();
		});
		return section;
	}

	async #loadDetail(id, body, signal, open) {
		try {
			await this.#wait.run(async () => {
				const { event } = await this.#client.detail(id, signal);
				if (signal.aborted) return;
				for (const player of body.querySelectorAll('audio')) player.pause();
				body.replaceChildren(this.#details.render(event));
				if (this.#adminActions && id === this.#savedId) this.#calendarWarning.attach(body);
				if (this.#adminActions) body.append(this.#actions(id, signal));
			});
		} catch (error) {
			if (signal.aborted) return;
			const message = document.createElement('p');
			message.setAttribute('role', 'status');
			message.textContent = error.message;
			const retry = document.createElement('button');
			retry.type = 'button';
			retry.className = 'btn btn-outline-secondary btn-sm';
			retry.textContent = 'Retry';
			retry.addEventListener('click', () => this.#loadDetail(id, body, signal));
			body.replaceChildren(message, retry);
		}
		// Wait for the overlay to release focus, including when transitions are disabled.
		if (!signal.aborted) open?.();
	}

	#actions(id, signal) {
		const actions = this.#adminActions.content.cloneNode(true);
		const errorMessage = actions.querySelector('[role="alert"]');
		for (const [name, open] of Object.entries(this.#actionsByName)) {
			const button = actions.querySelector(`[data-action="${name}"]`);
			button.addEventListener('click', async () => {
				errorMessage.hidden = true;
				// Give the native dialogs a return target even on browsers that don't focus clicks.
				button.focus({ preventScroll: true });
				try {
					await open(id, signal);
				} catch (error) {
					if (signal.aborted) return;
					errorMessage.textContent = error.message;
					errorMessage.hidden = false;
				}
			});
		}
		return actions;
	}
}
