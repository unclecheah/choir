// Manage row order in the DOM so input values stay with their rows.
export class SortableRows {
	#list;
	#scrollArea;
	#changed;
	#drag;
	#frame;

	constructor(list, scrollArea, onChange) {
		this.#list = list;
		this.#scrollArea = scrollArea;
		this.#changed = onChange;
		list.addEventListener('keydown', event => this.#keyboard(event));
		list.addEventListener('pointerdown', event => this.#start(event));
		list.addEventListener('pointermove', event => {
			if (this.#drag?.id === event.pointerId) this.#drag.y = event.clientY;
		});
		list.addEventListener('pointerup', event => {
			if (this.#drag?.id !== event.pointerId) return;
			this.#drag.y = event.clientY;
			this.#placeRow();
			this.#end(true);
		});
		list.addEventListener('lostpointercapture', event => {
			if (this.#drag?.id === event.pointerId) this.cancel();
		});
	}

	cancel() {
		if (this.#drag) this.#end(false);
	}

	#keyboard(event) {
		const grip = event.target.closest('[data-grip]');
		if (!grip || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
		event.preventDefault();
		if (this.#drag) return;
		const row = grip.closest('li');
		const up = event.key === 'ArrowUp';
		const target = up ? row.previousElementSibling : row.nextElementSibling;
		if (!target) return;
		if (up) target.before(row);
		else target.after(row);
		grip.focus({ preventScroll: true });
		row.scrollIntoView({ block: 'nearest' });
		this.#changed(row);
	}

	#start(event) {
		const grip = event.target.closest('[data-grip]');
		if (!grip || event.button !== 0 || !event.isPrimary || this.#drag) return;
		event.preventDefault();
		const row = grip.closest('li');
		const { top, height } = row.getBoundingClientRect();
		this.#drag = {
			row, grip, id: event.pointerId, originalNext: row.nextElementSibling,
			offset: event.clientY - top, height, y: event.clientY,
		};
		this.#list.setPointerCapture(event.pointerId);
		row.classList.add('is-dragging');
		this.#frame = requestAnimationFrame(() => this.#move());
	}

	#move() {
		const { y } = this.#drag;
		const viewport = this.#scrollArea.getBoundingClientRect();
		const edge = Math.min(48, viewport.height / 4);
		if (y < viewport.top + edge) this.#scrollArea.scrollTop -= 8;
		if (y > viewport.bottom - edge) this.#scrollArea.scrollTop += 8;

		this.#placeRow();
		this.#frame = requestAnimationFrame(() => this.#move());
	}

	#placeRow() {
		const { row, height, offset, y } = this.#drag;
		const bounds = this.#list.getBoundingClientRect();
		const top = Math.max(bounds.top, Math.min(y - offset, bounds.bottom - height));
		const middle = top + height / 2;
		let target = row;
		while (target.previousElementSibling && middle < target.previousElementSibling.getBoundingClientRect().bottom) {
			target = target.previousElementSibling;
		}
		if (target !== row) target.before(row);
		else {
			while (target.nextElementSibling && middle > target.nextElementSibling.getBoundingClientRect().top) {
				target = target.nextElementSibling;
			}
			if (target !== row) target.after(row);
		}
		row.style.transform = '';
		row.style.transform = `translateY(${top - row.getBoundingClientRect().top}px)`;
	}

	#end(commit) {
		cancelAnimationFrame(this.#frame);
		const { row, grip, originalNext, id } = this.#drag;
		this.#drag = null;
		if (this.#list.hasPointerCapture(id)) this.#list.releasePointerCapture(id);
		row.classList.remove('is-dragging');
		row.style.transform = '';
		if (!commit) this.#list.insertBefore(row, originalNext);
		grip.focus({ preventScroll: true });
		if (row.nextElementSibling !== originalNext) this.#changed(row);
	}
}
