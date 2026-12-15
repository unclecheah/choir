import { SortableRows } from '../../../components/SortableRows.js';
import './event-rows.css';

const definitions = {
	role: [
		{ key: 'role', label: 'Role', icon: 'person-badge', limit: 64 },
		{ key: 'person', label: 'Person', icon: 'person', limit: 64 },
	],
	hymn: [
		{ key: 'type', label: 'Hymn type', icon: 'tag', limit: 32 },
		{ key: 'title', label: 'Hymn', icon: 'music-note-beamed', limit: 255 },
	],
};

export class EventRows {
	#kind;
	#list;
	#add;
	#status;
	#sort;
	#suggestions;
	#sequence = 0;

	constructor(body, kind, suggestions) {
		this.#kind = kind;
		this.#suggestions = suggestions;
		const section = document.createElement('section');
		section.className = 'event-rows';
		section.setAttribute('aria-labelledby', `editor-${kind}s`);
		section.innerHTML = `
			<header>
				<h3 id="editor-${kind}s">${kind === 'role' ? 'Roles' : 'Hymns'}</h3>
				<button type="button" class="event-action" data-add="${kind}">
					<i class="bi bi-plus-lg" aria-hidden="true"></i>Add ${kind}
				</button>
			</header>
			<p class="event-rows__hint">
				${kind === 'hymn' ? '<span id="hymn-search-help"></span>' : ''}
				<span id="${kind}-help">Drag the grip or focus it and use the up and down arrows.</span>
			</p>
			<ol></ol>
			<span class="visually-hidden" role="status"></span>`;
		body.append(section);
		this.#list = section.querySelector('ol');
		this.#add = section.querySelector('[data-add]');
		this.#status = section.querySelector('[role="status"]');
		this.#sort = new SortableRows(this.#list, body, row => {
			this.#numberRows();
			const position = Array.from(this.#list.children).indexOf(row) + 1;
			this.#status.textContent = `Moved ${kind} to position ${position} of ${this.#list.childElementCount}.`;
		});
		this.#add.addEventListener('click', () => {
			this.#sort.cancel();
			const row = this.#append({});
			this.#numberRows();
			row.scrollIntoView({ block: 'nearest' });
			row.querySelector('input').focus({ preventScroll: true });
		});
	}

	reset(items) {
		this.#sort.cancel();
		this.#list.replaceChildren();
		this.#status.textContent = '';
		for (const item of items) this.#append(item);
		this.#numberRows();
	}

	get pairs() {
		return Array.from(this.#list.children, row => {
			const [first, second] = row.querySelectorAll('input');
			return { first, second, book: row.dataset.book, originalId: row.hasAttribute('data-row-id') ? Number(row.dataset.rowId) : null };
		});
	}

	#append(item) {
		const row = document.createElement('li');
		// Keep legacy metadata attached to the row even when its position changes.
		if (item.id != null) row.dataset.rowId = item.id;
		if (item.book != null) row.dataset.book = item.book;
		const key = `${this.#kind}-${++this.#sequence}`;
		row.innerHTML = `
			<button type="button" data-grip aria-describedby="${this.#kind}-help">
				<i class="bi bi-grip-vertical" aria-hidden="true"></i>
			</button>
			<div class="event-rows__fields"></div>
			<button type="button" data-remove><i class="bi bi-trash" aria-hidden="true"></i></button>`;
		const fields = row.querySelector('.event-rows__fields');
		for (const { key: name, label, icon, limit } of definitions[this.#kind]) {
			const field = document.createElement('div');
			field.className = 'event-field';
			field.innerHTML = `
				<input id="${key}-${name}" name="${this.#kind}s[${name}][]" placeholder=" " maxlength="${limit}">
				<label for="${key}-${name}"><i class="bi bi-${icon}" aria-hidden="true"></i>${label}</label>`;
			const input = field.querySelector('input');
			input.value = item[name] ?? '';
			fields.append(field);
			this.#suggestions.attach(input, name, fields);
		}
		const [first, second] = fields.querySelectorAll('input');
		first.dataset.requiredMessage = this.#kind === 'role' ? 'Enter a role for this person.' : 'Enter a hymn type.';
		const updateRequirement = () => {
			first.required = Boolean(second.value.trim());
		};
		updateRequirement();
		second.addEventListener('input', updateRequirement);
		row.querySelector('[data-remove]').addEventListener('click', () => {
			this.#sort.cancel();
			const neighbor = row.nextElementSibling ?? row.previousElementSibling;
			row.remove();
			this.#numberRows();
			this.#status.textContent = `Removed ${this.#kind}.`;
			(neighbor?.querySelector('input') ?? this.#add).focus();
		});
		this.#list.append(row);
		return row;
	}

	#numberRows() {
		Array.from(this.#list.children).forEach((row, index) => {
			const label = `${this.#kind} ${index + 1}`;
			row.querySelector('[data-grip]').setAttribute('aria-label', 'Move ' + label);
			row.querySelector('[data-remove]').setAttribute('aria-label', 'Remove ' + label);
		});
		this.#list.dispatchEvent(new Event('rowschanged', { bubbles: true }));
	}
}
