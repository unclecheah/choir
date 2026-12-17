// The chosen score belongs to the draft, independently of the legacy database book.
export class ScoreField {
	#type;
	#title;
	#catalogue;
	#required;
	#book;
	#link = document.createElement('a');
	#message = document.createElement('span');
	match = null;

	constructor(fields, catalogue, { book, required }) {
		this.#type = fields.querySelector('input');
		this.#title = fields.querySelector('textarea');
		this.#catalogue = catalogue;
		this.#required = required;
		this.#book = book;
		this.#link.className = 'score-link';
		this.#link.target = '_blank';
		this.#link.rel = 'noopener noreferrer';
		this.#link.innerHTML = '<i class="bi bi-file-earmark-pdf" aria-hidden="true"></i>';
		this.#message.id = this.#title.id + '-score-message';
		this.#message.className = 'score-message';
		this.#title.parentElement.append(this.#link, this.#message);
		this.#title.setAttribute('aria-describedby', this.#title.getAttribute('aria-describedby') + ' ' + this.#message.id);

		this.#title.addEventListener('input', event => {
			this.#book = event.detail?.book;
			this.#update(false);
		});
		this.#type.addEventListener('input', () => this.#update(false));
		this.#title.addEventListener('blur', () => this.#update(true));
		this.#type.addEventListener('blur', () => this.#update(true));
		this.#update(true);
	}

	get empty() {
		return !this.#title.value.trim() && !this.#type.value.trim();
	}

	get error() {
		if (this.empty || this.match) return '';
		if (!this.#title.value.trim()) return this.#required ? 'Enter a hymn title or remove this row.' : '';
		if (!this.#catalogue.available) return this.#required ? 'Cannot verify this score.' : '';
		return 'Score not found.';
	}

	#update(showError) {
		this.match = this.#catalogue.score(this.#type.value, this.#title.value, this.#book);
		this.#link.hidden = !this.match;
		if (this.match) {
			const { url, title, book } = this.match;
			this.#link.href = url;
			this.#link.setAttribute('aria-label', `Open ${title} (${book}) PDF in a new tab`);
		} else {
			this.#link.removeAttribute('href');
		}

		const message = showError ? this.error : '';
		this.#message.textContent = message;
		this.#message.hidden = !message;
		this.#title.toggleAttribute('data-score-missing', Boolean(message));
		if (this.#required) {
			this.#title.setCustomValidity(this.error);
			if (message) this.#title.setAttribute('aria-invalid', 'true');
			else this.#title.removeAttribute('aria-invalid');
		}
	}
}
