export class EventClient {
	#endpoint;
	#refreshSession;
	#auth;

	constructor(endpoint, refreshSession, auth) {
		this.#endpoint = new URL(endpoint, window.location.href);
		this.#refreshSession = refreshSession;
		this.#auth = auth;
	}

	list(from, signal, id = null) {
		return this.#request({ action: 'list', from, ...(id === null ? {} : { id }) }, signal);
	}

	async save(draft) {
		const { event } = await this.#request({ action: 'save' }, undefined, draft);
		if (!Number.isInteger(event?.id) || event.id < 1 || event.date !== draft.date || (draft.id !== null && event.id !== draft.id)) {
			throw new Error('Could not confirm the save. Check the event list before trying again.');
		}
		return event;
	}

	detail(id, signal) {
		return this.#request({ action: 'detail', id }, signal);
	}

	calendarLink(id, signal) {
		return this.#request({ action: 'calendar-link', id }, signal);
	}

	async syncCalendar(id, signal, recreate) {
		const result = await this.#request({ action: 'calendar-sync', id }, signal, { recreate });
		if (result?.calendarWarning !== null && !result?.calendarWarning?.message) {
			throw new Error('Could not confirm the calendar update. Please retry.');
		}
		return result.calendarWarning;
	}

	async editorData(id, signal) {
		let event = null;
		if (id !== null) {
			({ event } = await this.#request({ action: 'editor', id }, signal));
			if (event?.id !== id || !event.revision || !Array.isArray(event.roles) || !Array.isArray(event.hymns)) {
				throw new Error('Could not load this event for editing.');
			}
		}

		try {
			const { books } = await this.#request({ action: 'catalogue' }, signal);
			return { event, books };
		} catch (error) {
			if (signal?.aborted || error.status === 401 || error.status === 403) throw error;
			// A missing catalogue still allows manually entered titles.
			return { event, books: null };
		}
	}

	async #request(parameters, signal, draft) {
		const syncing = parameters.action === 'calendar-sync';
		const url = new URL(this.#endpoint);
		for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, value);
		const options = { mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', signal };
		if (draft) {
			options.method = 'POST';
			options.headers = this.#auth.jsonHeaders();
			options.body = JSON.stringify(draft);
		}
		let response;
		let data;
		try {
			response = await fetch(url, options);
			if ((response.status === 401 || (draft && response.status === 403)) && !signal?.aborted) {
				const restored = await this.#refreshSession();
				if (restored && !draft) response = await fetch(url, options);
				if (restored && draft) throw new Error(syncing
					? 'Your session was refreshed. Please retry calendar sync.'
					: 'Your session was refreshed. Please save again.');
			}
			data = await response.json();
		} catch (error) {
			if (draft && [401, 403].includes(response?.status)) throw error;
			if (syncing) throw new Error('Could not confirm the calendar update. Please retry.');
			if (draft) throw new Error('Could not confirm the save. Check the event list before trying again.');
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
