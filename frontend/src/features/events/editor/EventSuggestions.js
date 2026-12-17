import { events, hymns } from '../../../../../public_html/config.example.json';
import { SuggestionList } from '../../../components/searchable-input/SuggestionList.js';
import { ScorePreview } from './ScorePreview.js';

function values(list, fallback) {
	return Array.isArray(list) ? list.filter(value => typeof value === 'string' && value.trim()) : fallback;
}

function options(values, book = '') {
	return values.map(value => ({ value, search: value.toLowerCase(), book }));
}

export class EventSuggestions {
	#list;
	#dialog;
	#roles;
	#types;
	#hymns = [];
	#psalms = [];
	#books;
	#preview;

	constructor(dialog, body, config) {
		this.#dialog = dialog;
		this.#preview = new ScorePreview(dialog, body);
		this.#list = new SuggestionList(dialog, body, dialog.id + '-suggestions');
		this.#roles = options(values(config.events?.roles, events.roles));
		this.#types = options(values(config.hymns?.types, hymns.types));
	}

	initialTypeRows() {
		return this.#types.map(item => ({ type: item.value }));
	}

	setCatalogue(books) {
		this.#list.close();
		this.#preview.clear();
		const hymns = options(values(books?.Hymns, []), 'Hymns');
		const psalms = options(values(books?.Psalms, []), 'Psalms');
		this.#books = Array.isArray(books?.Hymns) && Array.isArray(books?.Psalms)
			? new Map([['Hymns', new Set(books.Hymns)], ['Psalms', new Set(books.Psalms)]])
			: null;
		this.#hymns = hymns.concat(psalms);
		this.#psalms = psalms.concat(hymns);
		this.#dialog.querySelector('[data-search-help]').textContent = this.#hymns.length
			? 'Type at least two characters to search scores, or enter your own title.'
			: 'Score suggestions are unavailable. You can still enter your own titles.';
	}

	get available() {
		return Boolean(this.#books);
	}

	#psalmFirst(type, title) {
		return type.trim().toLowerCase() === 'psalm' || /^psalm/i.test(title.trim());
	}

	score(type, title, selectedBook) {
		const books = this.#psalmFirst(type, title) ? ['Psalms', 'Hymns'] : ['Hymns', 'Psalms'];
		const book = (selectedBook ? [selectedBook] : books).find(name => this.#books?.get(name)?.has(title));
		if (!book) return null;
		return { book, title, url: `/data/music/scores/${book}/${encodeURIComponent(title)}.pdf` };
	}

	attach(input, name, fields) {
		if (name === 'role') this.#list.attach(input, () => this.#roles);
		if (name === 'type') this.#list.attach(input, () => this.#types);
		if (name === 'title') {
			const type = fields.querySelector('input');
			input.setAttribute('aria-describedby', this.#dialog.id + '-search-help');
			this.#list.attach(input, () => {
				return this.#psalmFirst(type.value, input.value) ? this.#psalms : this.#hymns;
			}, { minimum: 2 });
		}
	}
}
