import './login-modal.css';
import { ModalFade } from './ModalFade.js';

export class AccountAccessDialog {
	#client;
	#wait;
	#dialog;
	#list;
	#message;
	#inviteForm;
	#options;
	#fade;

	constructor({ client, waitOverlay }) {
		this.#client = client;
		this.#wait = waitOverlay ?? { run: task => task() };
		this.#dialog = document.createElement('dialog');
		this.#dialog.className = 'login-modal login-modal--fade';
		this.#fade = new ModalFade(this.#dialog);
		this.#dialog.setAttribute('aria-label', 'Manage choir access');
		this.#dialog.innerHTML = `
			<div class="login-modal__panel">
				<header class="login-modal__header">
					<span>Manage choir access</span>
					<button class="login-modal__icon-button" type="button" aria-label="Close access management" data-close>
						<i class="bi bi-x-lg" aria-hidden="true"></i>
					</button>
				</header>
				<div class="login-modal__body login-modal__access">
					<section data-approvals>
						<h3>Awaiting approval</h3>
						<ul class="login-modal__accounts"></ul>
					</section>
					<form>
						<h3>Invite a member</h3>
						<div class="login-modal__field">
							<input id="invite-email" name="email" type="email" placeholder=" " autocomplete="email" required maxlength="254">
							<label for="invite-email">Email</label>
						</div>
						<button class="login-modal__primary" type="submit">Send invitation</button>
					</form>
					<p class="login-modal__message" role="status"></p>
				</div>
			</div>
		`;
		this.#list = this.#dialog.querySelector('ul');
		this.#message = this.#dialog.querySelector('[role="status"]');
		this.#inviteForm = this.#dialog.querySelector('form');
		const dismiss = () => void this.#fade.close();
		this.#dialog.querySelector('[data-close]').addEventListener('click', dismiss);
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			dismiss();
		});
		this.#inviteForm.addEventListener('submit', event => {
			event.preventDefault();
			const fields = Object.fromEntries(new FormData(this.#inviteForm));
			void this.#run(async () => {
				const result = await this.#client.submit('invite', fields);
				this.#inviteForm.reset();
				return result.message;
			});
		});
		document.body.append(this.#dialog);
	}

	async open(options) {
		if (this.#fade.closing) return;
		this.#options = options.signUpModes;
		this.#dialog.querySelector('[data-approvals]').hidden = !this.#options.includes('approval');
		this.#inviteForm.hidden = !this.#options.includes('invitation');
		this.#list.replaceChildren();
		this.#message.textContent = '';
		this.#fade.open();
		if (this.#options.includes('approval')) await this.#run(() => this.#refresh());
	}

	async #run(task) {
		this.#message.textContent = '';
		try {
			const message = await this.#wait.run(task);
			this.#message.textContent = message ?? '';
			this.#message.toggleAttribute('data-info', Boolean(message));
		} catch (error) {
			this.#message.textContent = error.message || 'The request could not be completed.';
			this.#message.removeAttribute('data-info');
		}
	}

	async #refresh() {
		const { users } = await this.#client.get('pending');
		if (!users.length) {
			const item = document.createElement('li');
			item.textContent = 'No verified accounts are awaiting approval.';
			this.#list.replaceChildren(item);
			return;
		}

		this.#list.replaceChildren(...users.map(user => {
			const item = document.createElement('li');
			const name = document.createElement('span');
			const detail = document.createElement('small');
			const approve = document.createElement('button');
			name.textContent = user.displayName;
			detail.textContent = `${user.username} · ${user.email}`;
			approve.type = 'button';
			approve.className = 'login-modal__link';
			approve.textContent = 'Approve';
			approve.setAttribute('aria-label', `Approve ${user.displayName}`);
			approve.addEventListener('click', () => void this.#run(async () => {
				const result = await this.#client.submit('approve', { id: user.id });
				await this.#refresh();
				return result.message;
			}));
			item.append(name, detail, approve);
			return item;
		}));
	}
}
