export class ModalFade {
	#dialog;
	#closing = false;

	constructor(dialog) {
		this.#dialog = dialog;
	}

	get closing() {
		return this.#closing;
	}

	open() {
		if (this.#dialog.open || this.#closing) return;
		this.#dialog.showModal();
		this.#dialog.scrollLeft = 0;
		this.#dialog.scrollTop = 0;
	}

	async close() {
		if (!this.#dialog.open || this.#closing) return;
		this.#closing = true;
		const opacity = window.getComputedStyle(this.#dialog).opacity;
		this.#dialog.style.setProperty('--login-fade-from', opacity);
		this.#dialog.setAttribute('data-closing', '');
		try {
			const fade = this.#dialog.getAnimations().find(animation => animation.animationName === 'login-modal-fade-out');
			if (fade) await fade.finished;
		} catch {
			// Changing motion preferences can cancel the fade.
		} finally {
			this.#dialog.close();
			this.#dialog.removeAttribute('data-closing');
			this.#dialog.style.removeProperty('--login-fade-from');
			this.#closing = false;
		}
	}
}
