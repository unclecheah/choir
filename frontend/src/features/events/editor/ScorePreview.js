import './score-preview.css';

// Share one popup across all the links in an accordion or dialog.
export class ScorePreview {
	#panel = document.createElement('div');
	#link;
	#timer;
	#request;
	#pages = new Map();

	constructor(container, content) {
		this.#panel.className = 'score-preview';
		this.#panel.hidden = true;
		this.#panel.setAttribute('aria-hidden', 'true');
		container.append(this.#panel);

		content.addEventListener('pointerover', event => {
			if (event.pointerType !== 'mouse') return;
			const link = event.target.closest('.score-link');
			if (link && this.#trigger(link).contains(event.target)) this.#schedule(link);
		});
		content.addEventListener('focusin', event => {
			if (event.target.matches('.score-link:focus-visible')) this.#schedule(event.target);
		});
		content.addEventListener('focusout', event => {
			if (event.target === this.#link) this.#hide();
		});
		container.addEventListener('pointerout', event => {
			if (!this.#link || event.pointerType !== 'mouse') return;
			const trigger = this.#trigger(this.#link);
			const inside = node => trigger.contains(node) || this.#panel.contains(node);
			if (inside(event.target) && !inside(event.relatedTarget)) this.#hide();
		});
		// After a field loses focus, Escape can target the page body outside the dialog.
		document.addEventListener('keydown', event => {
			if (event.key !== 'Escape' || !this.#link) return;
			if (!this.#panel.hidden) event.preventDefault();
			this.#hide();
		});
		for (const name of ['input', 'rowschanged', 'pointerdown', 'close']) {
			container.addEventListener(name, () => this.#hide());
		}
		content.addEventListener('scroll', () => this.#hide());
		const viewport = container === document.body ? window : container;
		viewport.addEventListener('scroll', () => this.#hide());
		window.addEventListener('resize', () => this.#hide());
	}

	#trigger(link) {
		return link.querySelector('[data-preview-icon]') ?? link;
	}

	clear() {
		this.#hide();
		this.#pages.clear();
	}

	#hide() {
		clearTimeout(this.#timer);
		this.#link = null;
		this.#request?.abort();
		this.#request = null;
		this.#panel.hidden = true;
		this.#panel.replaceChildren();
	}

	#schedule(link) {
		if (link === this.#link) return;
		this.#hide();
		this.#link = link;
		this.#timer = setTimeout(() => this.#show(link), 350);
	}

	async #show(link) {
		if (!link.getClientRects().length) return this.#hide();
		const url = link.href;
		this.#panel.hidden = false;
		this.#panel.textContent = 'Loading first page…';
		this.#position(link);
		this.#request = new AbortController();
		const { signal } = this.#request;
		try {
			let canvas = this.#pages.get(url);
			if (!canvas) {
				const { firstPage } = await import('./firstPage.js');
				if (signal.aborted) return;
				canvas = await firstPage(url, signal);
				if (signal.aborted) return;
				if (this.#pages.size >= 4) this.#pages.delete(this.#pages.keys().next().value);
				this.#pages.set(url, canvas);
			}
			this.#panel.replaceChildren(canvas);
		} catch {
			if (signal.aborted) return;
			this.#panel.textContent = 'Preview unavailable. Open the PDF to view it.';
		}
		this.#position(link);
	}

	#position(link) {
		const trigger = this.#trigger(link);
		const rect = trigger.getBoundingClientRect();
		const panel = this.#panel;
		// Keep the linked title clear and leave room to move down the icon column.
		if (trigger !== link && rect.left < 320) {
			const bounds = link.getBoundingClientRect();
			const above = bounds.top > innerHeight - bounds.bottom;
			const height = above ? bounds.top : innerHeight - bounds.bottom;
			panel.style.setProperty('--preview-height', Math.max(0, height - 24) + 'px');
			panel.style.maxWidth = innerWidth - 16 + 'px';
			panel.style.left = Math.max(8, Math.min(rect.right - 4, innerWidth - panel.offsetWidth - 8)) + 'px';
			panel.style.top = (above ? bounds.top - panel.offsetHeight : bounds.bottom) + 'px';
			return;
		}
		panel.style.removeProperty('--preview-height');
		const left = trigger !== link || rect.left >= innerWidth - rect.right;
		panel.style.maxWidth = Math.max(0, (left ? rect.left : innerWidth - rect.right) - 8) + 'px';
		panel.style.left = (left ? rect.left - panel.offsetWidth : rect.right) + 'px';
		const top = rect.top + (rect.height - panel.offsetHeight) / 2;
		panel.style.top = Math.max(8, Math.min(top, innerHeight - panel.offsetHeight - 8)) + 'px';
	}
}
