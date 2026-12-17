import { parseDate } from '../../../components/date-picker/date.js';

function rowValues(rows) {
	return rows.pairs
		.filter(({ first, second }) => first.value.trim() || second.value.trim())
		.map(({ first, second, book }) => [first.value, second.value, book]);
}

export class EventDraft {
	#form;
	#roles;
	#hymns;
	#status;
	#original;
	#id;
	#revision;

	constructor(form, roles, hymns) {
		this.#form = form;
		this.#roles = roles;
		this.#hymns = hymns;
		this.#status = form.querySelector('#event-editor-status');
		form.addEventListener('input', event => this.#update(event.target));
		form.addEventListener('change', event => this.#update(event.target, true));
		form.addEventListener('rowschanged', () => this.#summary());
	}

	begin(id, revision) {
		this.clear();
		this.#id = id;
		this.#revision = revision ?? null;
		this.#original = this.#snapshot();
	}

	clear() {
		this.#original = null;
		this.#id = null;
		this.#revision = null;
		for (const input of this.#form.querySelectorAll('[aria-invalid="true"]')) this.#mark(input, '');
		this.#summary();
	}

	get changed() {
		return this.#original !== null && this.#original !== this.#snapshot();
	}

	#snapshot() {
		const { title, start, note } = this.#form.elements;
		return JSON.stringify({
			title: title.value,
			start: parseDate(start.value, true) ?? start.value,
			note: note.value,
			roles: rowValues(this.#roles),
			hymns: rowValues(this.#hymns),
		});
	}

	values() {
		const { title, start, note } = this.#form.elements;
		return {
			id: this.#id,
			revision: this.#revision,
			title: title.value,
			...parseDate(start.value, true),
			note: note.value,
			roles: this.#roles.pairs.map(({ first, second }) => ({ role: first.value, person: second.value })),
			hymns: this.#hymns.pairs.map(({ first, second, originalId }) => ({
				type: first.value, title: second.value, originalId,
			})),
		};
	}

	showError(message) {
		this.#status.setAttribute('data-error', '');
		this.#status.textContent = message;
	}

	check() {
		for (const input of this.#form.querySelectorAll('input:not([readonly]), textarea')) {
			this.#mark(input, this.#message(input));
		}
		this.#summary(true);
		const first = this.#form.querySelector('[aria-invalid="true"]');
		if (!first) return true;
		first.parentElement.scrollIntoView({ block: 'center' });
		first.focus({ preventScroll: true });
		return false;
	}

	#update(input, committed = false) {
		if (!input.matches('input, textarea')) return;
		const row = input.closest('li');
		for (const field of row ? row.querySelectorAll('input, textarea') : [input]) {
			if (field === this.#form.elements.start && !committed && !field.hasAttribute('aria-invalid')) continue;
			this.#mark(field, this.#message(field));
		}
		this.#summary();
	}

	#message(input) {
		const value = input.value.trim();
		if (input.maxLength >= 0 && Array.from(input.value).length > input.maxLength) {
			return `Use at most ${input.maxLength} characters.`;
		}
		if (input === this.#form.elements.title && !value) return 'Enter an event title.';
		if (input === this.#form.elements.start && !parseDate(value, true)) {
			return 'Enter a valid date and time, e.g. 27 Dec 2026 10:00:00.';
		}
		if (!value && input.required) return input.dataset.requiredMessage;
		return '';
	}

	#mark(input, message) {
		const id = input.id + '-error';
		let error = input.parentElement.querySelector('.event-field__error');
		if (!message) {
			if (!error) return;
			error.remove();
			input.removeAttribute('aria-invalid');
			const other = input.getAttribute('aria-describedby').split(' ').filter(item => item !== id);
			if (other.length) input.setAttribute('aria-describedby', other.join(' '));
			else input.removeAttribute('aria-describedby');
			return;
		}
		if (!error) {
			error = document.createElement('span');
			error.className = 'event-field__error';
			error.id = id;
			input.parentElement.append(error);
			input.setAttribute('aria-invalid', 'true');
			input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), id].filter(Boolean).join(' '));
		}
		error.textContent = message;
	}

	#summary(checked = false) {
		const count = this.#form.querySelectorAll('[aria-invalid="true"]').length;
		this.#status.toggleAttribute('data-error', count > 0);
		const message = count
			? `${count} ${count === 1 ? 'field needs' : 'fields need'} attention.`
			: checked ? 'Checks passed.' : '';
		if (message !== this.#status.textContent) this.#status.textContent = message;
	}
}
