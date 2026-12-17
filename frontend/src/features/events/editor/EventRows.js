import { SortableRows } from '../../../components/SortableRows.js';
import { ScoreField } from './ScoreField.js';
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
	#prefix;
	#requireFirst;
	#scores = new WeakMap();
	#list;
	#add;
	#status;
	#sort;
	#suggestions;
	#sequence = 0;

	constructor(body, kind, suggestions, { requireFirst = true } = {}) {
		this.#kind = kind;
		this.#requireFirst = requireFirst;
		const scope = body.closest('dialog').id;
		this.#prefix = scope + '-' + kind;
		this.#suggestions = suggestions;
		const section = document.createElement('section');
		section.className = 'event-rows';
		section.setAttribute('aria-labelledby', this.#prefix + 's-heading');
		section.innerHTML = `
			<header>
				<h3 id="${this.#prefix}s-heading">${kind === 'role' ? 'Roles' : 'Hymns'}</h3>
				<button type="button" class="event-action" data-add="${kind}">
					<i class="bi bi-plus-lg" aria-hidden="true"></i>Add ${kind}
				</button>
			</header>
			<p class="event-rows__hint">
				${kind === 'hymn' ? `<span id="${scope}-search-help" data-search-help></span>` : ''}
				<span id="${this.#prefix}-help">Drag the grip or focus it and use the up and down arrows.</span>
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
			const [first, second] = row.querySelectorAll('input, textarea');
			return {
				first, second, book: row.dataset.book, score: this.#scores.get(row),
				originalId: row.hasAttribute('data-row-id') ? Number(row.dataset.rowId) : null,
			};
		});
	}

	#append(item) {
		const row = document.createElement('li');
		// Keep legacy metadata attached to the row even when its position changes.
		if (item.id != null) row.dataset.rowId = item.id;
		if (item.book != null) row.dataset.book = item.book;
		const key = `${this.#prefix}-${++this.#sequence}`;
		row.innerHTML = `
			<button type="button" data-grip aria-describedby="${this.#prefix}-help">
				<i class="bi bi-grip-vertical" aria-hidden="true"></i>
			</button>
			<div class="event-rows__fields"></div>
			<button type="button" data-remove><i class="bi bi-trash" aria-hidden="true"></i></button>`;
		const fields = row.querySelector('.event-rows__fields');
		for (const { key: name, label, icon, limit } of definitions[this.#kind]) {
			const field = document.createElement('div');
			field.className = 'event-field';
			const input = document.createElement(name === 'title' ? 'textarea' : 'input');
			input.id = key + '-' + name;
			input.name = `${this.#kind}s[${name}][]`;
			input.placeholder = ' ';
			input.maxLength = limit;
			input.value = item[name] ?? '';
			if (name === 'title') this.#wrapTitle(input, field);
			field.innerHTML = `<label for="${input.id}"><i class="bi bi-${icon}" aria-hidden="true"></i>${label}</label>`;
			field.prepend(input);
			fields.append(field);
			this.#suggestions.attach(input, name, fields);
		}
		if (this.#kind === 'hymn') {
			this.#scores.set(row, new ScoreField(fields, this.#suggestions, {
				book: item.scoreBook, required: !this.#requireFirst,
			}));
		}
		if (this.#requireFirst) {
			const [first, second] = fields.querySelectorAll('input, textarea');
			first.dataset.requiredMessage = this.#kind === 'role' ? 'Enter a role for this person.' : 'Enter a hymn type.';
			const updateRequirement = () => {
				first.required = Boolean(second.value.trim());
			};
			updateRequirement();
			second.addEventListener('input', updateRequirement);
		}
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

	#wrapTitle(input, field) {
		// Wrap visually while keeping a single filename, including after a paste.
		input.rows = 1;
		input.addEventListener('keydown', event => {
			if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
		});
		const update = () => {
			if (input.value.includes('\n')) input.value = input.value.replace(/\n/g, ' ');
			if (!CSS.supports('field-sizing', 'content')) field.dataset.wrap = input.value;
		};
		update();
		input.addEventListener('input', update);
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
