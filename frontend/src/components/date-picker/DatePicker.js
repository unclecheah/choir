import { ModalFade } from '../login-modal/ModalFade.js';
import { displayDate, parseDate, singaporeToday } from './date.js';
import { MonthGrid } from './MonthGrid.js';
import './date-picker.css';

export class DatePicker {
	#dialog = document.createElement('dialog');
	#fade = new ModalFade(this.#dialog);
	#grid;
	#clock = [];
	#defaultTime;
	#trigger;

	constructor(input, { defaultTime } = {}) {
		this.input = input;
		this.#defaultTime = defaultTime;
		const label = defaultTime ? 'Choose date and time' : 'Choose date';
		this.#trigger = document.createElement('button');
		this.#trigger.type = 'button';
		this.#trigger.className = 'date-picker-trigger';
		this.#trigger.setAttribute('aria-haspopup', 'dialog');
		this.#trigger.setAttribute('aria-label', label);
		this.#trigger.innerHTML = '<i class="bi bi-calendar3" aria-hidden="true"></i>';
		input.parentElement.append(this.#trigger);
		this.#trigger.addEventListener('click', () => this.open());
		input.addEventListener('input', () => this.#validate());
		input.addEventListener('change', () => {
			const parsed = this.#validate();
			if (parsed) this.setValue(parsed.date, parsed.time);
		});
		input.addEventListener('keydown', event => {
			if (event.key === 'ArrowDown' && event.altKey) {
				event.preventDefault();
				this.open();
			} else if (event.key === 'Enter') {
				event.preventDefault();
				if (this.reportValidity()) input.blur();
			}
		});

		this.#dialog.className = 'date-picker login-modal--fade';
		this.#dialog.setAttribute('aria-label', label);
		this.#dialog.innerHTML = `
			<div data-month></div>
			<footer>
				<button type="button" data-today>Today</button>
				<button type="button" data-action="${defaultTime ? 'done' : 'cancel'}">${defaultTime ? 'Done' : 'Cancel'}</button>
			</footer>`;
		this.#grid = new MonthGrid(this.#dialog.querySelector('[data-month]'), () => {
			if (!defaultTime) void this.#apply();
		});
		if (defaultTime) this.#buildClock();
		this.#dialog.querySelector('[data-today]').addEventListener('click', () => this.#grid.choose(singaporeToday()));
		this.#dialog.querySelector('[data-action]').addEventListener('click', () => defaultTime ? this.#apply() : this.close());
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			void this.close();
		});
		this.#dialog.addEventListener('click', event => {
			if (event.target !== this.#dialog) return;
			const rect = this.#dialog.getBoundingClientRect();
			if (event.clientX < rect.left || event.clientX > rect.right ||
				event.clientY < rect.top || event.clientY > rect.bottom) void this.close();
		});
		document.body.append(this.#dialog);
		new ResizeObserver(() => this.#position()).observe(this.#dialog);
		window.addEventListener('resize', () => this.#position());
	}

	get date() {
		return parseDate(this.input.value, Boolean(this.#defaultTime))?.date;
	}

	setValue(date, time = this.#defaultTime) {
		this.input.value = date ? displayDate(date) + (time ? ' ' + time : '') : '';
		this.#validate();
	}

	reportValidity() {
		this.#validate();
		return this.input.reportValidity();
	}

	#validate() {
		const parsed = parseDate(this.input.value, Boolean(this.#defaultTime));
		const example = this.#defaultTime ? '27 Dec 2026 10:00:00' : '27 Dec 2026';
		this.input.setCustomValidity(parsed ? '' : `Enter a valid value such as ${example}.`);
		return parsed;
	}

	open() {
		if (this.#dialog.open || this.#fade.closing) return;
		const parsed = this.#validate();
		this.#grid.show(parsed?.date ?? singaporeToday());
		const time = parsed?.time ?? this.#defaultTime;
		this.#clock.forEach((field, index) => {
			field.value = time.split(':')[index];
			field.setCustomValidity('');
		});
		this.#fade.open();
		this.#position();
		this.#grid.focus();
	}

	close() {
		return this.#fade.close();
	}

	#position() {
		if (!this.#dialog.open) return;
		const anchor = this.input.getBoundingClientRect();
		const { offsetWidth: width, offsetHeight: height } = this.#dialog;
		const top = anchor.bottom + 6;
		const left = this.#defaultTime ? anchor.right - width : anchor.left;
		const maxTop = window.innerHeight - height - 6;
		const maxLeft = document.documentElement.clientWidth - width - 6;
		this.#dialog.style.left = Math.max(6, Math.min(left, maxLeft)) + 'px';
		this.#dialog.style.top = (top <= maxTop ? top : Math.max(6, maxTop / 2)) + 'px';
	}

	#buildClock() {
		const clock = document.createElement('div');
		clock.className = 'date-picker__time';
		clock.innerHTML = '<span>Time (SGT)</span>';
		for (const label of ['Hour', 'Minute', 'Second']) {
			const max = label === 'Hour' ? 23 : 59;
			const field = document.createElement('input');
			field.inputMode = 'numeric';
			field.maxLength = 2;
			field.setAttribute('aria-label', label);
			field.addEventListener('focus', () => field.select());
			field.addEventListener('input', () => field.setCustomValidity(''));
			field.addEventListener('blur', () => {
				if (/^\d$/.test(field.value)) field.value = '0' + field.value;
			});
			field.addEventListener('keydown', event => {
				if (event.key === 'Enter') void this.#apply();
				if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
				event.preventDefault();
				const next = (Number(field.value) || 0) + (event.key === 'ArrowUp' ? 1 : -1);
				field.value = String((next + max + 1) % (max + 1)).padStart(2, '0');
				field.setCustomValidity('');
			});
			if (this.#clock.length) clock.append(':');
			clock.append(field);
			this.#clock.push(field);
		}
		this.#dialog.querySelector('footer').before(clock);
	}

	async #apply() {
		if (this.#fade.closing) return;
		const invalid = this.#clock.find((field, i) => !/^\d{1,2}$/.test(field.value) || Number(field.value) > (i ? 59 : 23));
		if (invalid) {
			invalid.setCustomValidity('Enter a valid ' + invalid.getAttribute('aria-label').toLowerCase() + '.');
			invalid.reportValidity();
			return;
		}
		const time = this.#clock.map(field => field.value.padStart(2, '0')).join(':');
		const before = this.input.value;
		this.setValue(this.#grid.selected, time);
		await this.close();
		if (before !== this.input.value) {
			this.input.dispatchEvent(new Event('input', { bubbles: true }));
			this.input.dispatchEvent(new Event('change', { bubbles: true }));
		}
	}
}
