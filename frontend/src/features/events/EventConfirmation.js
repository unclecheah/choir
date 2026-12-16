import { ModalFade } from '../../components/login-modal/ModalFade.js';

export class EventConfirmation {
	#dialog = document.createElement('dialog');
	#fade = new ModalFade(this.#dialog);

	constructor({ id, title, description, cancel, confirm, onConfirm }) {
		this.#dialog.className = 'event-confirmation login-modal--fade';
		this.#dialog.id = id;
		this.#dialog.setAttribute('aria-labelledby', id + '-title');
		this.#dialog.setAttribute('aria-describedby', id + '-description');
		this.#dialog.innerHTML = `
			<h2 id="${id}-title"></h2>
			<p id="${id}-description"></p>
			<footer>
				<button class="event-action" type="button" data-keep autofocus></button>
				<button class="event-action" type="button" data-confirm></button>
			</footer>`;
		this.#dialog.querySelector('h2').textContent = title;
		this.#dialog.querySelector('p').textContent = description;
		this.#dialog.querySelector('[data-keep]').textContent = cancel;
		this.#dialog.querySelector('[data-confirm]').textContent = confirm;
		this.#dialog.querySelector('[data-keep]').addEventListener('click', () => this.close());
		this.#dialog.querySelector('[data-confirm]').addEventListener('click', async () => {
			if (this.#fade.closing) return;
			await this.close();
			await onConfirm();
		});
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			void this.close();
		});
		document.body.append(this.#dialog);
	}

	open() {
		this.#fade.open();
	}

	close() {
		return this.#fade.close();
	}
}
