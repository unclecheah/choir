import Collapse from 'bootstrap/js/dist/collapse.js';
import { EventDetails } from './EventDetails.js';
import './event-list.css';

const timeZone = 'Asia/Singapore';
const calendarDate = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const eventDate = new Intl.DateTimeFormat('en-SG', { timeZone, day: 'numeric', month: 'short', year: 'numeric' });
const eventTime = new Intl.DateTimeFormat('en-SG', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true });

export class EventList {
	#list;
	#date;
	#status;
	#client;
	#wait;
	#details = new EventDetails();
	#adminActions;
	#requests;

	constructor({ list, date, status, client, waitOverlay }) {
		this.#list = list;
		this.#date = date;
		this.#status = status;
		this.#client = client;
		this.#wait = waitOverlay;
		date.addEventListener('change', () => this.#load());
		status.querySelector('button').addEventListener('click', () => this.#load());
	}

	start(adminActions = null) {
		this.#adminActions = adminActions;
		const fields = Object.fromEntries(calendarDate.formatToParts().map(({ type, value }) => [type, value]));
		this.#date.value = `${fields.year}-${fields.month}-${fields.day}`;
		return this.#load();
	}

	clear() {
		this.#requests?.abort();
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

	async #load() {
		if (!this.#date.reportValidity()) return;
		const from = this.#date.value;
		this.clear();
		this.#requests = new AbortController();
		const { signal } = this.#requests;
		try {
			await this.#wait.run(async () => {
				const { events } = await this.#client.list(from, signal);
				if (signal.aborted) return;
				if (!events.length) {
					this.#setStatus('No events on or after this date.');
					return;
				}
				this.#list.append(...events.map(event => this.#card(event, signal)));
				const first = this.#list.querySelector('.accordion-collapse');
				Collapse.getOrCreateInstance(first, { toggle: false }).show();
			});
		} catch (error) {
			if (!signal.aborted) this.#setStatus(error.message, true);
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
				if (this.#adminActions) body.append(this.#adminActions.content.cloneNode(true));
				open?.();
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
			open?.();
		}
	}
}
