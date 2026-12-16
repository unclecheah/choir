import { ModalFade } from '../../components/login-modal/ModalFade.js';
import './event-confirmation.css';

export class EventConfirmation {
	#dialog = document.createElement('dialog');
	#fade = new ModalFade(this.#dialog);
	#pending = false;
	#action;
	#keep;
	#cancel;
	#onConfirm;
	#options;

	constructor({ id, title, description, cancel, confirm, confirmIcon, danger = false, onConfirm }) {
		this.#dialog.className = 'event-confirmation login-modal--fade';
		this.#dialog.id = id;
		this.#dialog.setAttribute('aria-labelledby', id + '-title');
		this.#dialog.setAttribute('aria-describedby', id + '-description');
		this.#dialog.innerHTML = `
			<h2 id="${id}-title"></h2>
			<div class="event-confirmation__description" id="${id}-description"></div>
			<footer>
				<button class="event-action" type="button" data-keep autofocus></button>
				<button class="event-action" type="button" data-confirm></button>
			</footer>`;
		this.#dialog.querySelector('h2').textContent = title;
		this.#dialog.querySelector('.event-confirmation__description').append(description);
		this.#cancel = cancel;
		this.#onConfirm = onConfirm;
		this.#keep = this.#dialog.querySelector('[data-keep]');
		const action = this.#dialog.querySelector('[data-confirm]');
		this.#action = action;
		if (confirmIcon) {
			const icon = document.createElement('i');
			icon.className = `bi ${confirmIcon}`;
			icon.setAttribute('aria-hidden', 'true');
			action.append(icon);
		}
		action.append(confirm);
		action.toggleAttribute('data-danger', danger);
		this.#keep.addEventListener('click', () => this.#dismiss());
		action.addEventListener('click', async () => {
			if (action.disabled || this.#fade.closing || !this.#dialog.open) return;
			const { submit, onConfirm } = this.#options;
			action.disabled = true;
			if (submit) {
				this.#pending = true;
				try {
					await submit();
				} catch (error) {
					if (this.#dialog.open && !this.#fade.closing) this.#showError(error);
					return;
				} finally {
					this.#pending = false;
				}
				if (!this.#dialog.open || this.#fade.closing) return;
			}
			await this.close();
			await onConfirm();
		});
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			void this.#dismiss();
		});
		document.body.append(this.#dialog);
	}

	open(options = {}) {
		if (this.#dialog.open || this.#pending || this.#fade.closing) return;
		this.#options = { onConfirm: this.#onConfirm, ...options };
		this.#keep.textContent = this.#cancel;
		this.#action.disabled = !this.#options.onConfirm;
		this.#dialog.querySelector('[role="alert"]')?.remove();
		this.#fade.open();
	}

	#showError(error) {
		const message = document.createElement('p');
		message.setAttribute('role', 'alert');
		message.textContent = error.message;
		this.#dialog.querySelector('footer').before(message);
		this.#keep.textContent = this.#options.errorAction?.label ?? 'Close';
		this.#keep.focus();
	}

	async #dismiss() {
		if (this.#pending || this.#fade.closing || !this.#dialog.open) return;
		const action = this.#action.disabled && this.#options.errorAction;
		await this.close();
		if (action) await action.run();
	}

	close() {
		this.#options = null;
		return this.#fade.close();
	}
}
