export class ThemeCycle {
	#button;
	#available = ['dark', 'light'];
	#key = 'choir-theme';

	constructor(button) {
		this.#button = button;
		this.#apply(this.#preference() ?? 'dark');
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
			// Keep the built-in Bootstrap themes if the runtime settings are unavailable.
		}
		const available = Array.isArray(config?.available)
			? config.available.filter(theme => theme === 'dark' || theme === 'light') : [];
		if (available.length) this.#available = [...new Set(available)];
		const preferred = this.#preference();
		const defaultTheme = this.#available.includes(config?.default) ? config.default : this.#available[0];
		this.#apply(this.#available.includes(preferred) ? preferred : defaultTheme);
		this.#button.hidden = this.#available.length < 2;
	}

	#preference() {
		try {
			const theme = localStorage.getItem(this.#key);
			return this.#available.includes(theme) ? theme : null;
		} catch {
			return null;
		}
	}

	#next() {
		const current = this.#available.indexOf(document.documentElement.dataset.bsTheme);
		return this.#available[(current + 1) % this.#available.length];
	}

	#apply(theme) {
		document.documentElement.dataset.bsTheme = theme;
		const next = this.#next();
		const label = `Switch to ${next} theme`;
		this.#button.setAttribute('aria-label', label);
		this.#button.title = label;
		this.#button.querySelector('i').className = next === 'light' ? 'bi bi-sun' : 'bi bi-moon-stars';
	}
}
