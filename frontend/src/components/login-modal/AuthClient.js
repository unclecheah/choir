export class AuthClient {
	#endpoint;
	#csrfToken;

	constructor(endpoint) {
		this.#endpoint = new URL(endpoint, window.location.href);
	}

	state() {
		return this.#request('state');
	}

	get(action) {
		return this.#request(action);
	}

	jsonHeaders() {
		return { 'Content-Type': 'application/json', 'X-CSRF-Token': this.#csrfToken };
	}

	async submit(action, fields = {}) {
		if (!this.#csrfToken) {
			await this.state();
		}
		return this.#request(action, fields);
	}

	async #request(action, fields) {
		const url = new URL(this.#endpoint);
		url.searchParams.set('action', action);
		const options = { mode: 'same-origin', credentials: 'same-origin', cache: 'no-store' };
		if (fields !== undefined) {
			options.method = 'POST';
			options.headers = this.jsonHeaders();
			options.body = JSON.stringify(fields);
		}

		let response;
		let data;
		try {
			response = await fetch(url, options);
			data = await response.json();
		} catch {
			throw new Error('Could not reach the sign-in service. Please try again.');
		}
		if (!response.ok) {
			throw new Error(data?.error ?? 'The request could not be completed.');
		}
		this.#csrfToken = data.csrfToken ?? this.#csrfToken;
		return data;
	}
}
