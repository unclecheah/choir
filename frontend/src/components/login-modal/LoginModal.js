import 'bootstrap-icons/font/bootstrap-icons.css';
import './login-modal.css';
import { ModalFade } from './ModalFade.js';

const screens = {
	login: { title: 'Log in', action: 'login', submit: 'Log in' },
	forgot: { title: 'Reset password', action: 'request-reset', submit: 'Send reset link' },
	signup: { title: 'Create an account', action: 'signup', submit: 'Sign up' },
	invite: { title: 'Accept your invitation', action: 'signup', submit: 'Create account' },
	verify: { title: 'Verify your email', action: 'verify', submit: 'Verify email' },
	reset: { title: 'Choose a new password', action: 'reset', submit: 'Reset password' },
};

const fields = {
	identifier: { label: 'Username or email', icon: 'person', attributes: 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254"' },
	displayName: { label: 'Display name', icon: 'person', attributes: 'autocomplete="name" maxlength="100"' },
	username: { label: 'Username', icon: 'person', attributes: 'autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="50"' },
	email: { label: 'Email', icon: 'envelope', type: 'email', attributes: 'autocomplete="email" autocapitalize="none" maxlength="254"' },
	password: { label: 'Password', icon: 'lock', type: 'password', attributes: 'autocomplete="current-password"' },
	newPassword: { label: 'Password', icon: 'lock', type: 'password', attributes: 'autocomplete="new-password" minlength="15"', name: 'password' },
	invitation: { label: 'Invitation code', icon: 'ticket-perforated', attributes: 'autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64"' },
};

let modalCount = 0;

export class LoginModal {
	#dialog;
	#body;
	#form;
	#client;
	#wait;
	#onSignIn;
	#id = `login-modal-${++modalCount}`;
	#options = { signUpModes: [] };
	#view = 'login';
	#token = '';
	#pending = false;
	#changingView = false;
	#fade;
	#animations = [];

	constructor({ client, waitOverlay, logoUrl, title = 'Sign in', onSignIn = () => {} }) {
		this.#client = client;
		this.#wait = waitOverlay ?? { run: task => task() };
		this.#onSignIn = onSignIn;
		this.#dialog = document.createElement('dialog');
		this.#dialog.className = 'login-modal login-modal--fade';
		this.#fade = new ModalFade(this.#dialog);
		this.#dialog.setAttribute('aria-labelledby', `${this.#id}-title`);
		this.#dialog.innerHTML = `
			<div class="login-modal__panel">
				<header class="login-modal__header">
					<span class="login-modal__brand"><img alt=""><span></span></span>
					<button class="login-modal__icon-button" type="button" aria-label="Close sign-in" data-close>
						<i class="bi bi-x-lg" aria-hidden="true"></i>
					</button>
				</header>
				<div class="login-modal__body"><form class="login-modal__form" novalidate></form></div>
			</div>
		`;
		const brand = this.#dialog.querySelector('.login-modal__brand');
		brand.querySelector('span').textContent = title;
		const logo = brand.querySelector('img');
		if (logoUrl) logo.src = logoUrl;
		else logo.hidden = true;
		this.#body = this.#dialog.querySelector('.login-modal__body');
		this.#form = this.#body.querySelector('form');
		const dismiss = () => {
			if (!this.#pending) void this.#dismiss();
		};
		this.#dialog.querySelector('[data-close]').addEventListener('click', dismiss);
		this.#dialog.addEventListener('cancel', event => {
			event.preventDefault();
			dismiss();
		});
		let backdropPressed = false;
		this.#dialog.addEventListener('pointerdown', event => {
			backdropPressed = event.target === this.#dialog;
		});
		this.#dialog.addEventListener('click', event => {
			if (backdropPressed && event.target === this.#dialog) dismiss();
			backdropPressed = false;
		});
		this.#form.addEventListener('submit', event => {
			event.preventDefault();
			void this.#submit();
		});
		this.#form.addEventListener('click', event => this.#onClick(event));
		document.body.append(this.#dialog);
	}

	setOptions(options) {
		this.#options = { ...options, signUpModes: options?.signUpModes ?? [] };
		if (this.#dialog.open && !this.#pending && !this.#changingView && !this.#fade.closing) {
			const allowed = this.#viewAllowed(this.#view);
			this.#show(allowed ? this.#view : 'login', allowed ? this.#token : '');
			this.#focusField();
		}
	}

	open(view = this.#view, token = view === this.#view ? this.#token : '') {
		if (this.#pending || this.#changingView || this.#fade.closing) return;
		const allowed = this.#viewAllowed(view);
		this.#show(allowed ? view : 'login', allowed ? token : '');
		this.#fade.open();
		this.#focusField();
		if (!allowed) this.#message('This sign-in option is currently unavailable.');
	}

	async #dismiss() {
		if (!this.#dialog.open || this.#fade.closing) return;
		await this.#fade.close();
		this.#form.reset();
	}

	#viewAllowed(view) {
		switch (view) {
			case 'login': return true;
			case 'forgot':
			case 'reset': return this.#options.forgotPassword === true;
			case 'verify': return this.#options.signUpModes.includes('approval');
			case 'invite': return this.#options.signUpModes.includes('invitation');
			case 'signup': return this.#options.signUpModes.length > 0;
			default: return false;
		}
	}

	#onClick(event) {
		const button = event.target.closest('button');
		if (!button || this.#pending || this.#changingView || this.#fade.closing) return;
		if (button.dataset.view) {
			void this.#changeView(button.dataset.view);
		} else if (button.hasAttribute('data-reveal')) {
			const password = this.#form.elements.namedItem('password');
			const shown = password.type === 'password';
			password.type = shown ? 'text' : 'password';
			button.setAttribute('aria-pressed', String(shown));
			button.querySelector('i').className = shown ? 'bi bi-eye-slash' : 'bi bi-eye';
		}
	}

	#show(view, token) {
		for (const animation of this.#animations) animation.cancel();
		this.#animations = [];
		const identifier = this.#dialog.open ? this.#form.elements.namedItem('identifier')?.value : undefined;
		this.#view = view;
		this.#token = token;
		const screen = screens[view];
		const login = view === 'login';
		const choices = this.#options.rememberMe || this.#options.forgotPassword;
		this.#form.innerHTML = `
			<h2 id="${this.#id}-title">${screen.title}</h2>
			${this.#fields(view)}
			${login && choices ? `
				<div class="login-modal__choices">
					${this.#options.rememberMe ? '<label><input type="checkbox" name="remember"> Remember me</label>' : ''}
					${this.#options.forgotPassword ? '<button class="login-modal__link" type="button" data-view="forgot">Forgot password?</button>' : ''}
				</div>` : ''}
			<p class="login-modal__message" role="alert"></p>
			<button class="login-modal__primary" type="submit">${screen.submit}</button>
			${login && this.#options.signUpModes.length
				? '<button class="login-modal__link login-modal__footer" type="button" data-view="signup">Sign up</button>' : ''}
			${!login ? '<button class="login-modal__link login-modal__footer" type="button" data-view="login">Back to log in</button>' : ''}
		`;
		const field = this.#form.elements.namedItem('identifier');
		if (field) field.value = identifier ?? (login ? this.#options.defaultUser ?? '' : '');
	}

	async #changeView(view, message) {
		const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (animate) {
			this.#changingView = true;
			const opacity = window.getComputedStyle(this.#form).opacity;
			const fade = this.#form.animate({ opacity: [opacity, 0] }, { duration: 100, easing: 'ease-in', fill: 'forwards' });
			this.#animations.push(fade);
			try {
				await fade.finished;
			} catch {
				// A cancelled animation still allows the view to change if the modal is open.
			} finally {
				this.#changingView = false;
			}
			if (!this.#dialog.open || this.#fade.closing) {
				fade.cancel();
				return;
			}
		}

		const previousHeight = animate ? this.#body.getBoundingClientRect().height : 0;
		this.#show(view, '');
		if (message) this.#message(message, true);
		if (animate) {
			const height = this.#body.getBoundingClientRect().height;
			const timing = { duration: 180, easing: 'ease-out' };
			this.#animations = [
				this.#body.animate({ height: [`${previousHeight}px`, `${height}px`] }, timing),
				this.#form.animate({ opacity: [0, 1] }, timing),
			];
		}
		this.#focusField();
	}

	#fields(view) {
		switch (view) {
			case 'forgot': return this.#field('identifier');
			case 'reset': return this.#field('newPassword');
			case 'verify':
				return '<p class="login-modal__hint">Enter the password you chose when you signed up.</p>' + this.#field('password');
			case 'invite':
			case 'signup': {
				const showCode = view === 'signup' && this.#options.signUpModes.includes('invitation');
				const needsCode = showCode && !this.#options.signUpModes.includes('approval');
				const hint = view === 'invite'
					? '<p class="login-modal__hint">Use the email address that received the invitation.</p>'
					: needsCode ? '' : '<p class="login-modal__hint">Verify your email to request choir access.</p>';
				return hint + ['displayName', 'username', 'email', 'newPassword'].map(name => this.#field(name)).join('')
					+ (showCode ? this.#field('invitation', needsCode) : '');
			}
			default: return this.#field('identifier') + this.#field('password');
		}
	}

	#field(key, required = true) {
		const field = fields[key];
		const id = `${this.#id}-${key}`;
		const name = field.name ?? key;
		const password = field.type === 'password';
		return `<div class="login-modal__field">
			<input id="${id}" name="${name}" type="${field.type ?? 'text'}" placeholder=" "
				${field.attributes} ${required ? 'required' : ''} ${password ? 'class="login-modal__password"' : ''}>
			<label for="${id}"><i class="bi bi-${field.icon}" aria-hidden="true"></i>${field.label}${required ? '' : ' (optional)'}</label>
			${password ? '<button class="login-modal__icon-button login-modal__eye" type="button" aria-label="Show password" aria-pressed="false" data-reveal><i class="bi bi-eye" aria-hidden="true"></i></button>' : ''}
		</div>`;
	}

	#focusField() {
		const identifier = this.#form.elements.namedItem('identifier');
		if (this.#view === 'login' && identifier?.value.trim()) {
			this.#form.elements.namedItem('password').focus({ preventScroll: true });
			return;
		}
		this.#form.querySelector('input')?.focus({ preventScroll: true });
	}

	#message(text, info = false) {
		const message = this.#form.querySelector('.login-modal__message');
		message.textContent = text;
		message.toggleAttribute('data-info', info);
	}

	async #submit() {
		if (this.#pending || this.#changingView || this.#fade.closing) return;
		this.#message('');
		for (const field of this.#form.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid');
		const invalid = this.#form.querySelector('input:invalid');
		if (invalid) {
			invalid.setAttribute('aria-invalid', 'true');
			this.#message(invalid.validationMessage);
			invalid.focus();
			return;
		}
		const data = Object.fromEntries(new FormData(this.#form));
		if (this.#view === 'login') data.remember = data.remember === 'on';
		if (this.#view === 'invite') data.invitation = this.#token;
		if (this.#view === 'verify' || this.#view === 'reset') data.token = this.#token;
		this.#pending = true;
		const submit = this.#form.querySelector('[type="submit"]');
		submit.disabled = true;
		try {
			const result = await this.#wait.run(() => this.#client.submit(screens[this.#view].action, data));
			if (this.#view === 'login') {
				await this.#dismiss();
				await this.#onSignIn(result);
			} else {
				await this.#changeView('login', result.message);
			}
		} catch (error) {
			this.#message(error.message || 'The request could not be completed.');
		} finally {
			submit.disabled = false;
			this.#pending = false;
		}
	}
}
