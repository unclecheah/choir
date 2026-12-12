import './wait-overlay.css';

export class WaitOverlay {
	#dialog;
	#activeWaits = new Set();
	#exit;

	constructor({ logoUrl, label = 'Please wait…' }) {
		this.#dialog = document.createElement('dialog');
		this.#dialog.className = 'wait-overlay';
		this.#dialog.setAttribute('aria-label', label);
		this.#dialog.innerHTML = `
			<div class="wait-overlay__perspective" aria-hidden="true">
				<div class="wait-overlay__logo">
					<span class="wait-overlay__face wait-overlay__front"><img alt=""></span>
					<span class="wait-overlay__face wait-overlay__back"><img alt=""></span>
					<span class="wait-overlay__face wait-overlay__left"></span>
					<span class="wait-overlay__face wait-overlay__right"></span>
					<span class="wait-overlay__face wait-overlay__top"></span>
					<span class="wait-overlay__face wait-overlay__bottom"></span>
				</div>
			</div>
			<span class="wait-overlay__label"></span>
		`;
		this.#dialog.querySelector('.wait-overlay__label').textContent = label;
		for (const image of this.#dialog.querySelectorAll('img')) {
			image.src = logoUrl;
		}
		this.#dialog.addEventListener('cancel', (event) => event.preventDefault());
		document.body.append(this.#dialog);
	}

	begin() {
		const wait = Symbol();
		this.#activeWaits.add(wait);

		if (this.#activeWaits.size === 1) {
			try {
				if (this.#dialog.open) {
					this.#exit = undefined;
					this.#setFadeOrigin();
					this.#dialog.removeAttribute('data-closing');
				} else {
					this.#dialog.showModal();
				}
			} catch (error) {
				this.#activeWaits.delete(wait);
				throw error;
			}
		}

		return () => {
			if (this.#activeWaits.delete(wait) && this.#activeWaits.size === 0) {
				return this.#hide();
			}
		};
	}

	async run(task) {
		const finish = this.begin();
		try {
			return await task();
		} finally {
			await finish();
		}
	}

	#setFadeOrigin() {
		const opacity = window.getComputedStyle(this.#dialog).opacity;
		this.#dialog.style.setProperty('--wait-fade-from', opacity);
		return Number(opacity);
	}

	async #hide() {
		const exit = Symbol();
		this.#exit = exit;
		try {
			if (this.#setFadeOrigin() > .05) {
				this.#dialog.setAttribute('data-closing', '');
				const fade = this.#dialog.getAnimations().find(animation => animation.animationName === 'wait-overlay-fade-out');
				if (fade) await fade.finished;
			}
		} catch {
			// Restarting a wait or changing motion preferences can cancel the fade.
		} finally {
			if (this.#exit === exit) {
				this.#exit = undefined;
				this.#dialog.close();
				this.#dialog.removeAttribute('data-closing');
				this.#dialog.style.removeProperty('--wait-fade-from');
			}
		}
	}
}
