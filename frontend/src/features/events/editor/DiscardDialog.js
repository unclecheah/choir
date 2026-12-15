import { ModalFade } from '../../../components/login-modal/ModalFade.js';

export class DiscardDialog {
	#dialog = document.createElement('dialog');
	#fade = new ModalFade(this.#dialog);

	constructor(discard) {
		this.#dialog.className = 'event-discard login-modal--fade';
		this.#dialog.setAttribute('aria-labelledby', 'discard-title');
		this.#dialog.setAttribute('aria-describedby', 'discard-description');
		this.#dialog.innerHTML = `
			<h2 id="discard-title">Discard changes?</h2>
			<p id="discard-description">You’ll lose the changes you made to this event.</p>
			<footer>
				<button class="event-action" type="button" data-keep autofocus>Keep editing</button>
				<button class="event-action" type="button" data-discard>Discard changes</button>
			</footer>`;
		this.#dialog.querySelector('[data-keep]').addEventListener('click', () => this.close());
		this.#dialog.querySelector('[data-discard]').addEventListener('click', async () => {
			if (this.#fade.closing) return;
			await this.close();
			await discard();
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
