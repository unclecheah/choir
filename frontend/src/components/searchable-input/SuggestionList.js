import './suggestion-list.css';

// One popup per form. The text box retains focus and always accepts free text.
export class SuggestionList {
	#list = document.createElement('div');
	#viewport;
	#input;
	#items = [];
	#active = -1;

	constructor(container, viewport, id) {
		this.#viewport = viewport;
		this.#list.id = id;
		this.#list.className = 'suggestion-list';
		this.#list.hidden = true;
		this.#list.setAttribute('role', 'listbox');
		container.append(this.#list);
		this.#list.addEventListener('mousedown', event => event.preventDefault());
		this.#list.addEventListener('click', event => {
			const option = event.target.closest('[role="option"]');
			if (option) this.#choose(Number(option.dataset.index));
		});
		viewport.addEventListener('scroll', () => this.#position());
		container.addEventListener('scroll', () => this.#position());
		window.addEventListener('resize', () => this.#position());
		window.visualViewport?.addEventListener('resize', () => this.#position());
		window.visualViewport?.addEventListener('scroll', () => this.#position());
	}

	attach(input, options, { minimum = 0 } = {}) {
		if (input instanceof HTMLTextAreaElement) {
			input.setAttribute('aria-haspopup', 'listbox');
		} else {
			input.setAttribute('role', 'combobox');
			input.setAttribute('aria-expanded', 'false');
		}
		input.setAttribute('aria-autocomplete', 'list');
		input.setAttribute('aria-controls', this.#list.id);
		input.autocomplete = 'off';
		const show = (all = false) => {
			const query = input.value.trim();
			if (query.length < minimum) return this.close();
			const words = all && !minimum ? [] : query.toLowerCase().split(/\s+/);
			const matches = options().filter(item => words.every(word => item.search.includes(word)));
			this.#show(input, matches);
		};
		input.addEventListener('focus', () => show(true));
		input.addEventListener('click', () => {
			if (!this.#input) show(true);
		});
		input.addEventListener('input', () => show());
		input.addEventListener('blur', () => this.close());
		input.addEventListener('keydown', event => {
			if (event.isComposing) return;
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				if (!this.#input) show(true);
				if (!this.#input) return;
				event.preventDefault();
				const down = event.key === 'ArrowDown';
				const count = this.#items.length;
				const next = this.#active < 0 ? (down ? 0 : count - 1) : (this.#active + (down ? 1 : -1) + count) % count;
				this.#highlight(next);
			} else if (event.key === 'Escape' && this.#input) {
				event.preventDefault();
				this.close();
			} else if (event.key === 'Enter' && this.#input) {
				event.preventDefault();
				if (this.#active < 0) this.close();
				else this.#choose(this.#active);
			}
		});
	}

	close() {
		if (!this.#input) return;
		if (this.#input.hasAttribute('aria-expanded')) this.#input.setAttribute('aria-expanded', 'false');
		this.#input.removeAttribute('aria-activedescendant');
		this.#input = null;
		this.#items = [];
		this.#active = -1;
		this.#list.hidden = true;
		this.#list.replaceChildren();
	}

	#show(input, matches) {
		this.close();
		if (!matches.length) return;
		this.#input = input;
		this.#items = matches;
		const fragment = document.createDocumentFragment();
		for (const [index, item] of matches.entries()) {
			const option = document.createElement('div');
			option.id = `${this.#list.id}-${index}`;
			option.dataset.index = index;
			option.setAttribute('role', 'option');
			option.setAttribute('aria-selected', 'false');
			const label = document.createElement('span');
			label.textContent = item.value;
			option.append(label);
			if (item.book) {
				const book = document.createElement('small');
				book.textContent = item.book;
				option.append(book);
			}
			fragment.append(option);
		}
		this.#list.append(fragment);
		this.#list.setAttribute('aria-label', input.labels[0].textContent + ' suggestions');
		this.#list.hidden = false;
		this.#list.scrollTop = 0;
		if (input.hasAttribute('aria-expanded')) input.setAttribute('aria-expanded', 'true');
		this.#position();
	}

	#position() {
		if (!this.#input) return;
		// Leave room for validation text below the active input.
		const anchor = this.#input.hasAttribute('aria-invalid') ? this.#input.parentElement : this.#input;
		const rect = anchor.getBoundingClientRect();
		const bounds = this.#viewport.getBoundingClientRect();
		if (rect.bottom <= bounds.top || rect.top >= bounds.bottom) return this.close();
		const screen = window.visualViewport;
		const top = (screen?.offsetTop ?? 0) + 6;
		const bottom = top + (screen?.height ?? window.innerHeight) - 12;
		// Keep the editor header and actions accessible, except on very short screens.
		let below = Math.min(bottom, bounds.bottom - 6) - rect.bottom - 5;
		let above = rect.top - Math.max(top, bounds.top + 6) - 14;
		if (Math.max(above, below) < 100) {
			below = bottom - rect.bottom - 5;
			above = rect.top - top - 14;
		}
		const up = below < Math.min(266, this.#items.length * 44 + 2) && above > below;
		const width = Math.min(Math.max(rect.width, this.#items[0].book ? 320 : 170), document.documentElement.clientWidth - 12);
		const style = this.#list.style;
		style.width = width + 'px';
		const left = rect.left + (rect.width - width) / 2;
		style.left = Math.max(6, Math.min(left, document.documentElement.clientWidth - width - 6)) + 'px';
		style.maxHeight = Math.max(44, Math.min(266, up ? above : below)) + 'px';
		style.top = (up ? rect.top - this.#list.offsetHeight - 14 : rect.bottom + 5) + 'px';
	}

	#highlight(index) {
		this.#list.children[this.#active]?.setAttribute('aria-selected', 'false');
		this.#active = index;
		const option = this.#list.children[index];
		option.setAttribute('aria-selected', 'true');
		this.#input.setAttribute('aria-activedescendant', option.id);
		option.scrollIntoView({ block: 'nearest' });
	}

	#choose(index) {
		const input = this.#input;
		input.value = this.#items[index].value;
		input.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: this.#items[index] }));
		input.dispatchEvent(new Event('change', { bubbles: true }));
		this.close();
	}
}
