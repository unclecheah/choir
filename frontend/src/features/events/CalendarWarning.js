import { EventConfirmation } from './EventConfirmation.js';

export class CalendarWarning {
	#panel = document.createElement('div');
	#retry;
	#recreate;
	#confirmation;
	#sync;
	#missingId;

	constructor(sync) {
		this.#sync = sync;
		this.#panel.className = 'alert alert-warning calendar-warning';
		this.#panel.innerHTML = `
			<p role="alert"></p>
			<button type="button" class="event-action" data-retry>Retry Calendar Sync</button>
			<button type="button" class="event-action" data-recreate hidden>Recreate Entry…</button>`;
		this.#retry = this.#panel.querySelector('[data-retry]');
		this.#recreate = this.#panel.querySelector('[data-recreate]');
		this.#retry.addEventListener('click', () => this.#run());
		this.#recreate.addEventListener('click', () => {
			this.#confirmation ??= new EventConfirmation({
				id: 'calendar-recreate',
				title: 'Recreate calendar entry?',
				description: 'If the entry is still missing, a new entry will be created on the same calendar using the latest saved event details. It will replace the old link.',
				cancel: 'Cancel',
				confirm: 'Recreate Entry',
				onConfirm: () => this.#run(this.#missingId),
			});
			this.#confirmation.open();
		});
	}

	show(warning) {
		this.#panel.hidden = !warning;
		this.#missingId = warning?.recreate;
		this.#panel.querySelector('p').textContent = warning?.message ?? '';
		this.#recreate.hidden = !this.#missingId;
	}

	attach(body) {
		if (!this.#panel.hidden) body.prepend(this.#panel);
	}

	close() {
		void this.#confirmation?.close();
		this.show(null);
	}

	async #run(recreate) {
		if (this.#retry.disabled || !this.#panel.isConnected || this.#panel.hidden) return;
		this.#retry.disabled = this.#recreate.disabled = true;
		const panel = this.#panel.closest('.accordion-collapse');
		try {
			const warning = await this.#sync(recreate);
			if (!this.#panel.isConnected || !panel.contains(this.#panel)) return;
			this.show(warning);
			if (!warning) {
				this.#panel.remove();
				panel.previousElementSibling.querySelector('button').focus({ preventScroll: true });
			}
		} catch (error) {
			if (panel.isConnected && panel.contains(this.#panel)) this.show({ message: error.message });
		} finally {
			this.#retry.disabled = this.#recreate.disabled = false;
			if (!this.#panel.hidden) this.#retry.focus({ preventScroll: true });
		}
	}
}
