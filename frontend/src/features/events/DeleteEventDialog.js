import { displayDate, parseDate } from '../../components/date-picker/date.js';
import { EventConfirmation } from './EventConfirmation.js';

export class DeleteEventDialog {
	#content = document.createElement('div');
	#confirmation;

	constructor() {
		this.#content.className = 'delete-event';
		this.#content.innerHTML = `
			<div class="delete-event__summary">
				<strong data-title></strong>
				<span data-start></span>
				<small data-id></small>
			</div>
			<p>This will permanently delete the event, its roles and its hymn list.</p>
			<p data-calendar>The linked Google Calendar entry will also be removed.</p>
			<p class="delete-event__warning">This action cannot be undone.</p>`;
		this.#confirmation = new EventConfirmation({
			id: 'delete-event',
			title: 'Delete Event?',
			description: this.#content,
			cancel: 'Cancel',
			confirm: 'Delete Event',
			confirmIcon: 'bi-trash',
			danger: true,
		});
	}

	open({ id, title, date, time, gcalid }, { submit, onDeleted, onRefresh }) {
		const start = typeof date === 'string' ? `${displayDate(date)} ${time}` : '';
		const parsed = parseDate(start, true);
		if (!parsed || parsed.date !== date || (gcalid !== null && typeof gcalid !== 'string')) {
			throw new Error('Could not verify the event details. Please try again.');
		}
		this.#content.querySelector('[data-title]').textContent = title?.trim() || 'Untitled event';
		this.#content.querySelector('[data-start]').textContent = `${start} SGT`;
		this.#content.querySelector('[data-id]').textContent = `Event #${id}`;
		this.#content.querySelector('[data-calendar]').hidden = !gcalid;
		this.#confirmation.open({
			submit,
			onConfirm: onDeleted,
			errorAction: { label: 'Refresh list', run: onRefresh },
		});
	}

	close() {
		return this.#confirmation.close();
	}
}
