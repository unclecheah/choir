import { events, hymns } from '../../../../../public_html/config.example.json';
import { SuggestionList } from '../../../components/searchable-input/SuggestionList.js';

function values(list, fallback) {
	return Array.isArray(list) ? list.filter(value => typeof value === 'string' && value.trim()) : fallback;
}

function options(values, book = '') {
	return values.map(value => ({ value, search: value.toLowerCase(), book }));
}

export class EventSuggestions {
	#list;
	#roles;
	#types;
	#hymns = [];
	#psalms = [];

	constructor(dialog, body, config) {
		this.#list = new SuggestionList(dialog, body, 'event-suggestions');
		this.#roles = options(values(config.events?.roles, events.roles));
		this.#types = options(values(config.hymns?.types, hymns.types));
	}

	defaultHymns() {
		return this.#types.map(item => ({ type: item.value }));
	}

	setCatalogue(books) {
		this.#list.close();
		const hymns = options(values(books?.Hymns, []), 'Hymns');
		const psalms = options(values(books?.Psalms, []), 'Psalms');
		this.#hymns = hymns.concat(psalms);
		this.#psalms = psalms.concat(hymns);
	}

	attach(input, name, fields) {
		if (name === 'role') this.#list.attach(input, () => this.#roles);
		if (name === 'type') this.#list.attach(input, () => this.#types);
		if (name === 'title') {
			const type = fields.querySelector('input');
			input.setAttribute('aria-describedby', 'hymn-search-help');
			this.#list.attach(input, () => {
				const psalm = type.value.trim().toLowerCase() === 'psalm' || /^psalm/i.test(input.value.trim());
				return psalm ? this.#psalms : this.#hymns;
			}, { minimum: 2 });
		}
	}
}
