import { ModalFade } from '../../components/login-modal/ModalFade.js';
import './calendar-preview.css';

function eventTime({ start, end }) {
	const from = new Date(start.dateTime);
	const to = new Date(end.dateTime);
	const format = new Intl.DateTimeFormat('en-GB', {
		timeZone: start.timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
		hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
		second: from.getUTCSeconds() || to.getUTCSeconds() ? '2-digit' : undefined,
	});
	const zone = start.timeZone === 'Asia/Singapore' ? 'SGT' : start.timeZone;
	return `${format.formatRange(from, to)} ${zone}`;
}

export class CalendarPreview {
	#dialog = document.createElement('dialog');
	#fade = new ModalFade(this.#dialog);

	constructor() {
		this.#dialog.className = 'calendar-preview login-modal--fade';
		this.#dialog.setAttribute('aria-labelledby', 'calendar-preview-heading');
		this.#dialog.setAttribute('aria-describedby', 'calendar-preview-status');
		this.#dialog.innerHTML = `
			<header>
				<i class="bi bi-calendar3" aria-hidden="true"></i>
				<h2 id="calendar-preview-heading">Google Calendar preview</h2>
			</header>
			<div class="calendar-preview__body" tabindex="0" role="region" aria-label="Calendar entry">
				<h3></h3>
				<p class="calendar-preview__time"></p>
				<p class="calendar-preview__description"></p>
			</div>
			<footer>
				<p id="calendar-preview-status">Saved to the choir website only.</p>
				<button class="event-action" type="button" autofocus>Done</button>
			</footer>`;
		this.#dialog.querySelector('button').addEventListener('click', () => this.close());
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			void this.close();
		});
		document.body.append(this.#dialog);
	}

	open(entry) {
		const body = this.#dialog.querySelector('.calendar-preview__body');
		const title = body.querySelector('h3');
		const time = body.querySelector('.calendar-preview__time');
		const description = body.querySelector('.calendar-preview__description');
		title.textContent = entry?.summary ?? 'Preview unavailable';
		try {
			time.textContent = entry ? eventTime(entry) : 'Check the Calendar settings before the next save.';
		} catch {
			// Some browsers have older time zone data. Keep the server's offsets visible.
			time.textContent = `${entry.start.dateTime} – ${entry.end.dateTime}`;
		}
		description.textContent = entry?.description ?? '';
		description.hidden = !description.textContent;
		this.#fade.open();
		body.scrollTop = 0;
		return new Promise(resolve => {
			this.#dialog.addEventListener('close', () => {
				title.textContent = time.textContent = description.textContent = '';
				resolve();
			}, { once: true });
		});
	}

	close() {
		return this.#fade.close();
	}
}
