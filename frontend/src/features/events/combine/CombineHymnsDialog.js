import { displayDate } from '../../../components/date-picker/date.js';
import { ModalFade } from '../../../components/login-modal/ModalFade.js';
import { EventConfirmation } from '../EventConfirmation.js';
import { EventRows } from '../editor/EventRows.js';
import { EventSuggestions } from '../editor/EventSuggestions.js';
import '../editor/event-editor.css';
import './combine-hymns.css';

function defaultRows(paths) {
	const rows = [];
	if (!Array.isArray(paths)) return rows;
	for (const path of paths) {
		if (typeof path !== 'string') continue;
		const match = /^(Hymns|Psalms)\/([^/\\\x00-\x1f]+)\.pdf$/.exec(path);
		if (match && match[2].trim()) rows.push({ type: '--', scoreBook: match[1], title: match[2] });
	}
	return rows;
}

export class CombineHymnsDialog {
	#dialog = document.createElement('dialog');
	#fade = new ModalFade(this.#dialog);
	#form;
	#body;
	#suggestions;
	#rows;
	#defaults;
	#opening = [];
	#original;
	#reset;
	#combine;
	#request;
	#busy = false;
	#error = '';
	#overwriteText = document.createElement('span');
	#overwrite = new EventConfirmation({
		id: 'replace-score',
		title: 'Replace existing PDF?',
		description: this.#overwriteText,
		cancel: 'Cancel',
		confirm: 'Replace PDF',
		danger: true,
	});
	#discard = new EventConfirmation({
		id: 'discard-combination',
		title: 'Discard changes?',
		description: 'You’ll lose your changes to this score. The event will stay unchanged.',
		cancel: 'Keep editing',
		confirm: 'Discard changes',
		danger: true,
		onConfirm: () => this.close(),
	});
	#restore = new EventConfirmation({
		id: 'reset-combination',
		title: 'Reset hymns?',
		description: 'Replace your edits with the default hymns and the original event list?',
		cancel: 'Keep editing',
		confirm: 'Reset hymns',
		onConfirm: () => this.#resetRows(),
	});

	constructor(config) {
		this.#defaults = defaultRows(config.hymns?.defaultHymns);
		this.#dialog.id = 'combine-hymns';
		this.#dialog.className = 'event-editor login-modal--fade';
		this.#dialog.setAttribute('aria-labelledby', 'combine-heading');
		this.#dialog.setAttribute('aria-describedby', 'combine-event');
		this.#dialog.innerHTML = `
			<form class="event-editor__panel" autocomplete="off">
				<header class="event-editor__header">
					<h2 id="combine-heading">Combine Hymns</h2>
					<span data-event-id></span>
				</header>
				<div class="event-editor__body">
					<div id="combine-event"><strong></strong><span></span></div>
					<fieldset class="combine-score">
						<legend>Score for</legend>
						<label class="event-action"><input type="radio" name="score" value="V" checked autofocus> Vocals</label>
						<label class="event-action"><input type="radio" name="score" value="M"> Musician</label>
					</fieldset>
				</div>
				<footer class="event-editor__footer">
					<p role="status"></p>
					<button class="event-action" type="button" data-reset>Reset</button>
					<button class="event-action" type="button" data-cancel>Cancel</button>
					<button class="event-action" type="submit" disabled>Combine</button>
				</footer>
			</form>`;
		this.#form = this.#dialog.querySelector('form');
		this.#body = this.#form.querySelector('.event-editor__body');
		this.#suggestions = new EventSuggestions(this.#dialog, this.#body, config);
		this.#rows = new EventRows(this.#body, 'hymn', this.#suggestions, { requireFirst: false });
		this.#reset = this.#form.querySelector('[data-reset]');
		this.#combine = this.#form.querySelector('[type="submit"]');
		this.#reset.addEventListener('click', () => this.#restore.open());
		this.#form.querySelector('[data-cancel]').addEventListener('click', () => this.#requestClose());
		this.#form.addEventListener('submit', event => {
			event.preventDefault();
			void this.#generate();
		});
		const update = () => {
			this.#error = '';
			this.#reset.disabled = this.#snapshot() === this.#original;
			this.#summary();
		};
		this.#form.addEventListener('input', update);
		this.#form.addEventListener('focusout', () => this.#summary());
		this.#form.addEventListener('rowschanged', update);
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			this.#requestClose();
		});
		this.#dialog.addEventListener('close', () => {
			if (this.#dialog.open) return;
			this.#opening = [];
			this.#suggestions.setCatalogue(null);
			this.#rows.reset([]);
			this.#original = null;
			this.#form.reset();
			this.#form.querySelector('[data-event-id]').textContent = '';
			this.#form.querySelector('#combine-event strong').textContent = '';
			this.#form.querySelector('#combine-event span').textContent = '';
		});
		document.body.append(this.#dialog);
	}

	open({ id, title, date, time, hymns, revision }, books, { submit, onCombined }) {
		if (this.#dialog.open || this.#fade.closing) return;
		this.#request = { id, revision, submit, onCombined };
		this.#form.querySelector('[data-event-id]').textContent = `#${id}`;
		this.#form.querySelector('#combine-event strong').textContent = title?.trim() || 'Untitled event';
		this.#form.querySelector('#combine-event span').textContent = `${displayDate(date)} ${time} SGT`;
		this.#form.elements.score.value = 'V';
		this.#suggestions.setCatalogue(books);
		this.#opening = [...this.#defaults, ...hymns.filter(hymn => hymn.title?.trim())];
		this.#resetRows();
		this.#fade.open();
	}

	#resetRows() {
		this.#rows.reset(this.#opening);
		this.#original = this.#snapshot();
		this.#reset.disabled = true;
		this.#body.scrollTop = 0;
		if (this.#dialog.open) this.#form.querySelector('input:checked').focus({ preventScroll: true });
	}

	#snapshot() {
		return JSON.stringify(this.#rows.pairs.map(({ first, second, score }) => [first.value, second.value, score.match?.book]));
	}

	#summary() {
		const status = this.#form.querySelector('footer p');
		const rows = this.#rows.pairs.filter(({ score }) => !score.empty);
		const errors = rows.filter(({ score }) => score.error).length;
		const editing = this.#body.contains(document.activeElement) && document.activeElement.matches('textarea, li input');
		// A list with no rows has no title control to carry the form error.
		const listError = !this.#suggestions.available ? 'Score catalogue unavailable. Reopen to retry.'
			: !rows.length ? 'Add at least one score.' : '';
		this.#form.querySelector('input[name="score"]').setCustomValidity(listError);
		this.#combine.disabled = this.#busy || Boolean(listError) || errors > 0;
		let message = this.#error || listError;
		if (!message && !editing && errors) message = `${errors} ${errors === 1 ? 'hymn needs' : 'hymns need'} attention.`;
		status.toggleAttribute('data-error', Boolean(message));
		const text = message || (errors ? '' : `${rows.length} ${rows.length === 1 ? 'score' : 'scores'} selected`);
		if (status.textContent !== text) status.textContent = text;
	}

	async #generate(replace) {
		const request = this.#request;
		if (!request || this.#busy || this.#fade.closing || !this.#form.checkValidity()) return;
		const part = this.#form.elements.score.value;
		const scores = this.#rows.pairs.filter(({ score }) => !score.empty)
			.map(({ score }) => ({ book: score.match.book, title: score.match.title }));
		this.#busy = true;
		this.#error = '';
		this.#summary();
		let result;
		try {
			result = await request.submit({ revision: request.revision, part, scores, replace });
		} catch (error) {
			if (this.#request === request) this.#error = error.message;
			return;
		} finally {
			this.#busy = false;
			if (this.#request === request) this.#summary();
		}
		if (this.#request !== request) return;
		if (result.confirmReplace) {
			const label = part === 'V' ? 'vocal' : 'musician';
			this.#overwriteText.textContent = `Event #${request.id} already has a ${label} score. Replace ${request.id}.${part}.pdf with this selection?`;
			this.#overwrite.open({ onConfirm: () => this.#generate(result.confirmReplace) });
			return;
		}
		await this.close();
		await request.onCombined(result);
	}

	#requestClose() {
		if (this.#busy || this.#fade.closing) return;
		if (this.#form.elements.score.value !== 'V' || this.#snapshot() !== this.#original) this.#discard.open();
		else void this.close();
	}

	async close() {
		this.#request = null;
		await this.#overwrite.close();
		await this.#restore.close();
		await this.#discard.close();
		return this.#fade.close();
	}
}
