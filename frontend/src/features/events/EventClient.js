export class EventClient {
	#endpoint;
	#refreshSession;

	constructor(endpoint, refreshSession) {
		this.#endpoint = new URL(endpoint, window.location.href);
		this.#refreshSession = refreshSession;
	}

	list(from, signal) {
		return this.#request({ action: 'list', from }, signal);
	}

	detail(id, signal) {
		return this.#request({ action: 'detail', id }, signal);
	}

	catalogue() {
		return this.#request({ action: 'catalogue' });
	}

	async #request(parameters, signal) {
		const url = new URL(this.#endpoint);
		for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, value);
		const options = { mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', signal };
		let response;
		let data;
		try {
			response = await fetch(url, options);
			if (response.status === 401 && !signal?.aborted && await this.#refreshSession()) {
				response = await fetch(url, options);
			}
			data = await response.json();
		} catch {
			throw new Error('Could not reach the choir events service.');
		}
		if (!response.ok) {
			const error = new Error(data?.error ?? 'Could not load choir events.');
			error.status = response.status;
			throw error;
		}
		return data;
	}
}
