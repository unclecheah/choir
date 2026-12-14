import { displayDate, singaporeToday } from './date.js';

const monthTitle = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export class MonthGrid {
	#heading;
	#days;
	#previous;
	#next;
	#cursor;
	#select;
	selected;

	constructor(container, select) {
		this.#select = select;
		container.innerHTML = `
			<div class="date-picker__navigation">
				<button type="button" aria-label="Previous month"><i class="bi bi-chevron-left" aria-hidden="true"></i></button>
				<strong aria-live="polite"></strong>
				<button type="button" aria-label="Next month"><i class="bi bi-chevron-right" aria-hidden="true"></i></button>
			</div>
			<div class="date-picker__week" aria-hidden="true">
				<span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
			</div>
			<div class="date-picker__days"></div>`;
		this.#heading = container.querySelector('strong');
		this.#days = container.querySelector('.date-picker__days');
		[this.#previous, this.#next] = container.querySelectorAll('button');
		this.#previous.addEventListener('click', () => this.#moveMonth(-1));
		this.#next.addEventListener('click', () => this.#moveMonth(1));
		this.#days.addEventListener('click', event => {
			if (event.target.dataset.date) this.choose(event.target.dataset.date);
		});
		this.#days.addEventListener('keydown', event => this.#navigate(event));
	}

	show(iso) {
		this.selected = iso;
		this.#cursor = new Date(iso + 'T00:00:00Z');
		this.#render();
	}

	choose(iso) {
		this.show(iso);
		this.focus();
		this.#select();
	}

	focus() {
		this.#days.querySelector('[tabindex="0"]').focus();
	}

	#moveMonth(delta) {
		const month = this.#cursor.getUTCMonth() + delta;
		const year = this.#cursor.getUTCFullYear();
		const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
		this.#cursor.setUTCMonth(month, Math.min(last, this.#cursor.getUTCDate()));
		this.#render();
	}

	#navigate(event) {
		const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
		if (!Object.hasOwn(steps, event.key)) return;
		event.preventDefault();
		const next = new Date(this.#cursor);
		next.setUTCDate(next.getUTCDate() + steps[event.key]);
		if (next.getUTCFullYear() < 1000 || next.getUTCFullYear() > 9999) return;
		this.#cursor = next;
		this.#render();
		this.focus();
	}

	#render() {
		const year = this.#cursor.getUTCFullYear();
		const month = this.#cursor.getUTCMonth();
		const date = new Date(Date.UTC(year, month, 1));
		const today = singaporeToday();
		this.#heading.textContent = monthTitle.format(date);
		this.#previous.disabled = year === 1000 && month === 0;
		this.#next.disabled = year === 9999 && month === 11;
		this.#days.replaceChildren();
		while (date.getUTCMonth() === month) {
			const iso = date.toISOString().slice(0, 10);
			const button = document.createElement('button');
			button.type = 'button';
			button.dataset.date = iso;
			button.textContent = date.getUTCDate();
			button.tabIndex = date.getUTCDate() === this.#cursor.getUTCDate() ? 0 : -1;
			button.setAttribute('aria-label', displayDate(iso));
			button.setAttribute('aria-pressed', String(iso === this.selected));
			if (iso === today) button.setAttribute('aria-current', 'date');
			if (date.getUTCDate() === 1) button.style.gridColumnStart = date.getUTCDay() + 1;
			this.#days.append(button);
			date.setUTCDate(date.getUTCDate() + 1);
		}
	}
}
