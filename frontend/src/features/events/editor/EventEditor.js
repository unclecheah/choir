import { ModalFade } from '../../../components/login-modal/ModalFade.js';
import { DatePicker } from '../../../components/date-picker/DatePicker.js';
import { validTime } from '../../../components/date-picker/date.js';
import { events } from '../../../../../public_html/config.example.json';
import { EventRows } from './EventRows.js';
import { EventSuggestions } from './EventSuggestions.js';
import './event-editor.css';

export class EventEditor {
	#dialog = document.createElement('dialog');
	#form;
	#fade = new ModalFade(this.#dialog);
	#start;
	#roles;
	#hymns;
	#suggestions;

	constructor(config = {}) {
		const defaultTime = validTime(config.events?.defaultTime) ? config.events.defaultTime : events.defaultTime;
		this.#dialog.className = 'event-editor login-modal--fade';
		this.#dialog.setAttribute('aria-labelledby', 'event-editor-heading');
		this.#dialog.setAttribute('aria-describedby', 'event-editor-status');
		this.#dialog.innerHTML = `
			<form class="event-editor__panel" autocomplete="off">
				<header class="event-editor__header">
					<h2 id="event-editor-heading"></h2>
					<span data-event-id></span>
				</header>
				<div class="event-editor__body">
					<section aria-labelledby="event-details-heading">
						<h3 id="event-details-heading">Event details</h3>
						<div class="event-editor__details">
							<div class="event-field">
								<input id="editor-title" name="title" placeholder=" " maxlength="120" required autofocus>
								<label for="editor-title"><i class="bi bi-calendar-event" aria-hidden="true"></i>Title</label>
							</div>
							<div class="event-field">
								<input id="editor-start" name="start" placeholder=" " required spellcheck="false">
								<label for="editor-start"><i class="bi bi-clock" aria-hidden="true"></i>Date and time (SGT)</label>
							</div>
							<div class="event-field event-editor__wide">
								<textarea id="editor-note" name="note" placeholder=" " rows="3" maxlength="1024"></textarea>
								<label for="editor-note"><i class="bi bi-card-text" aria-hidden="true"></i>Note</label>
							</div>
							<div class="event-field event-editor__wide" data-calendar-id hidden>
								<input id="editor-calendar" name="gcalid" readonly>
								<label for="editor-calendar"><i class="bi bi-lock" aria-hidden="true"></i>Google Calendar ID</label>
							</div>
						</div>
					</section>
				</div>
				<footer class="event-editor__footer">
					<p id="event-editor-status" role="status">Preview only. Changes won’t be saved.</p>
					<button class="event-action" type="button" data-cancel>Cancel</button>
					<button class="event-action" type="submit" disabled></button>
				</footer>
			</form>`;
		this.#form = this.#dialog.querySelector('form');
		const body = this.#form.querySelector('.event-editor__body');
		this.#start = new DatePicker(this.#form.elements.start, { defaultTime });
		this.#suggestions = new EventSuggestions(this.#dialog, body, config);
		this.#roles = new EventRows(body, 'role', this.#suggestions);
		this.#hymns = new EventRows(body, 'hymn', this.#suggestions);
		this.#dialog.addEventListener('close', () => {
			if (this.#dialog.open) return;
			this.#suggestions.setCatalogue(null);
			this.#roles.reset([]);
			this.#hymns.reset([]);
			this.#form.reset();
		});
		this.#form.addEventListener('submit', event => event.preventDefault());
		this.#form.querySelector('[data-cancel]').addEventListener('click', () => this.close());
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			this.close();
		});
		document.body.append(this.#dialog);
	}

	open({ id = null, date, time, title = '', note = '', gcalid = '', roles = [], hymns = [], books }) {
		if (this.#dialog.open || this.#fade.closing) return;
		const editing = id !== null;
		this.#form.querySelector('h2').textContent = editing ? 'Edit Event' : 'Add Event';
		this.#form.querySelector('[data-event-id]').textContent = editing ? `#${id}` : '';
		this.#form.querySelector('[type="submit"]').textContent = editing ? 'Save Changes' : 'Add Event';
		this.#form.querySelector('[data-calendar-id]').hidden = !gcalid;

		const fields = this.#form.elements;
		fields.title.value = title;
		this.#start.setValue(date, time);
		fields.note.value = note;
		fields.gcalid.value = gcalid;
		this.#suggestions.setCatalogue(books);
		this.#roles.reset(editing ? roles : [{}]);
		this.#hymns.reset(editing ? hymns : this.#suggestions.defaultHymns());
		this.#form.querySelector('#hymn-search-help').textContent = books?.Hymns?.length || books?.Psalms?.length
			? 'Type at least two characters to search scores, or enter your own title.'
			: 'Score suggestions are unavailable. You can still enter your own titles.';
		this.#form.querySelector('.event-editor__body').scrollTop = 0;
		this.#fade.open();
	}

	async close() {
		await this.#start.close();
		return this.#fade.close();
	}
}
