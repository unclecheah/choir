import { ModalFade } from '../../../components/login-modal/ModalFade.js';
import { DatePicker } from '../../../components/date-picker/DatePicker.js';
import { validTime } from '../../../components/date-picker/date.js';
import { events } from '../../../../../public_html/config.example.json';
import { EventRows } from './EventRows.js';
import { EventSuggestions } from './EventSuggestions.js';
import { EventDraft } from './EventDraft.js';
import { EventConfirmation } from '../EventConfirmation.js';
import './event-editor.css';

export class EventEditor {
	#dialog = document.createElement('dialog');
	#form;
	#fade = new ModalFade(this.#dialog);
	#start;
	#roles;
	#hymns;
	#suggestions;
	#draft;
	#save;
	#onSaved;
	#submit;
	#calendarLink;
	#linkRequest;
	#discard = new EventConfirmation({
		id: 'discard',
		title: 'Discard changes?',
		description: 'You’ll lose the changes you made to this event.',
		cancel: 'Keep editing',
		confirm: 'Discard changes',
		danger: true,
		onConfirm: () => this.close(),
	});

	constructor(config, { save, onSaved, calendarLink }) {
		this.#calendarLink = calendarLink;
		this.#save = save;
		this.#onSaved = onSaved;
		const defaultTime = validTime(config.events?.defaultTime) ? config.events.defaultTime : events.defaultTime;
		this.#dialog.className = 'event-editor login-modal--fade';
		this.#dialog.setAttribute('aria-labelledby', 'event-editor-heading');
		this.#dialog.setAttribute('aria-describedby', 'event-editor-status');
		this.#dialog.innerHTML = `
			<form class="event-editor__panel" autocomplete="off" novalidate>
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
								<a hidden target="_blank" rel="noopener noreferrer" aria-label="Open in Google Calendar (new tab)" title="Open in Google Calendar">
									<i class="bi bi-box-arrow-up-right" aria-hidden="true"></i>
								</a>
							</div>
						</div>
					</section>
				</div>
				<footer class="event-editor__footer">
					<p id="event-editor-status" role="status"></p>
					<button class="event-action" type="button" data-check>Check</button>
					<button class="event-action" type="button" data-cancel>Cancel</button>
					<button class="event-action" type="submit"></button>
				</footer>
			</form>`;
		this.#form = this.#dialog.querySelector('form');
		this.#submit = this.#form.querySelector('[type="submit"]');
		const body = this.#form.querySelector('.event-editor__body');
		this.#start = new DatePicker(this.#form.elements.start, { defaultTime });
		this.#suggestions = new EventSuggestions(this.#dialog, body, config);
		this.#roles = new EventRows(body, 'role', this.#suggestions);
		this.#hymns = new EventRows(body, 'hymn', this.#suggestions);
		this.#draft = new EventDraft(this.#form, this.#roles, this.#hymns);
		this.#dialog.addEventListener('close', () => {
			if (this.#dialog.open) return;
			this.#draft.clear();
			this.#suggestions.setCatalogue(null);
			this.#roles.reset([]);
			this.#hymns.reset([]);
			this.#form.reset();
		});
		this.#form.addEventListener('submit', event => {
			event.preventDefault();
			void this.#saveDraft();
		});
		this.#form.querySelector('[data-check]').addEventListener('click', () => this.#draft.check());
		this.#form.querySelector('[data-cancel]').addEventListener('click', () => this.#requestClose());
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			this.#requestClose();
		});
		document.body.append(this.#dialog);
	}

	open({ id = null, date, time, title, note, gcalid, revision, roles = [], hymns = [], books }) {
		if (this.#dialog.open || this.#fade.closing) return;
		const editing = id !== null;
		this.#form.querySelector('h2').textContent = editing ? 'Edit Event' : 'Add Event';
		this.#form.querySelector('[data-event-id]').textContent = editing ? `#${id}` : '';
		this.#submit.textContent = editing ? 'Save Changes' : 'Add Event';
		this.#form.querySelector('[data-calendar-id]').hidden = !gcalid;
		if (editing && gcalid) void this.#loadLink(id, gcalid);

		const fields = this.#form.elements;
		fields.title.value = title ?? '';
		this.#start.setValue(date, time);
		fields.note.value = note ?? '';
		fields.gcalid.value = gcalid ?? '';
		this.#suggestions.setCatalogue(books);
		this.#roles.reset(editing ? roles : [{}]);
		this.#hymns.reset(editing ? hymns : this.#suggestions.defaultHymns());
		this.#form.querySelector('#hymn-search-help').textContent = books?.Hymns?.length || books?.Psalms?.length
			? 'Type at least two characters to search scores, or enter your own title.'
			: 'Score suggestions are unavailable. You can still enter your own titles.';
		this.#form.querySelector('.event-editor__body').scrollTop = 0;
		this.#draft.begin(id, revision);
		this.#fade.open();
	}

	async #loadLink(id, gcalid) {
		const link = this.#form.querySelector('[data-calendar-id] a');
		this.#linkRequest = new AbortController();
		const { signal } = this.#linkRequest;
		try {
			const result = await this.#calendarLink(id, signal);
			if (signal.aborted || result.gcalid !== gcalid || !result.link) return;
			link.href = result.link;
			link.hidden = false;
		} catch {
			// The ID and editor remain usable if Google cannot provide a link.
		}
	}

	async #saveDraft() {
		if (this.#submit.disabled || this.#fade.closing || !this.#draft.check()) return;
		this.#submit.disabled = true;
		let saved;
		try {
			saved = await this.#save(this.#draft.values());
			if (!this.#dialog.open || this.#fade.closing) return;
			await this.close();
		} catch (error) {
			if (this.#dialog.open) this.#draft.showError(error.message);
			return;
		} finally {
			this.#submit.disabled = false;
		}
		await this.#onSaved(saved);
	}

	#requestClose() {
		if (this.#fade.closing || this.#submit.disabled) return;
		if (this.#draft.changed) this.#discard.open();
		else void this.close();
	}

	// Also used when the admin session ends. Never leave a draft visible then.
	async close() {
		this.#linkRequest?.abort();
		const link = this.#form.querySelector('[data-calendar-id] a');
		link.hidden = true;
		link.removeAttribute('href');
		await this.#discard.close();
		await this.#start.close();
		return this.#fade.close();
	}
}
