import { theme as defaults } from '../../../public_html/config.example.json';
import '../styles/themes.css';

const colourKeys = ['base', 'top', 'row', 'ink', 'heading', 'label', 'link'];

function themeId(value) {
	if (value === 'dark') return 'midnight';
	if (value === 'light') return 'parchment';
	return typeof value === 'string' && Object.hasOwn(defaults.palettes, value) ? value : null;
}

export class ThemeCycle {
	#button;
	#available = defaults.available;
	#palettes;
	#key = 'choir-theme';

	constructor(button) {
		this.#button = button;
		this.#apply(this.#preference() ?? defaults.default);
		button.addEventListener('click', () => {
			const next = this.#next();
			this.#apply(next);
			try {
				localStorage.setItem(this.#key, next);
			} catch {
				// The active theme still works when browser storage is unavailable.
			}
		});
	}

	async load() {
		let config;
		try {
			const response = await fetch('/config.json', { cache: 'no-store', mode: 'same-origin' });
			if (response.ok) config = (await response.json())?.theme;
		} catch {
			// Use the bundled example settings when the host config is unavailable.
		}
		this.#palettes = config?.palettes;
		const available = Array.isArray(config?.available) ? config.available.map(themeId).filter(Boolean) : [];
		if (available.length) this.#available = [...new Set(available)];
		const preferred = this.#preference();
		const configured = themeId(config?.default);
		const defaultTheme = this.#available.includes(configured) ? configured : this.#available[0];
		this.#apply(this.#available.includes(preferred) ? preferred : defaultTheme);
		this.#button.hidden = this.#available.length < 2;
	}

	#preference() {
		try {
			return themeId(localStorage.getItem(this.#key));
		} catch {
			return null;
		}
	}

	#next() {
		const current = this.#available.indexOf(document.documentElement.dataset.choirTheme);
		return this.#available[(current + 1) % this.#available.length];
	}

	#name(theme) {
		const name = this.#palettes?.[theme]?.name;
		return typeof name === 'string' && name.trim() ? name.trim() : defaults.palettes[theme].name;
	}

	#apply(theme) {
		const root = document.documentElement;
		const palette = defaults.palettes[theme];
		const overrides = this.#palettes?.[theme];
		root.dataset.choirTheme = theme;
		root.dataset.bsTheme = ['dark', 'light'].includes(overrides?.mode) ? overrides.mode : palette.mode;
		for (const key of colourKeys) {
			const colour = overrides?.[key];
			const valid = typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour);
			root.style.setProperty(`--choir-${key}`, valid ? colour : palette[key]);
		}
		const label = `${this.#name(theme)} · Switch to ${this.#name(this.#next())}`;
		this.#button.setAttribute('aria-label', label);
		this.#button.title = label;
	}
}
