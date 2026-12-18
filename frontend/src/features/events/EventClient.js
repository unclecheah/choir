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

	async delete({ id, revision, gcalid }, signal) {
		try {
			const result = await this.#request({ action: 'delete', id }, signal, { revision, gcalid });
			if (result?.deletedId === id) return;
		} catch (error) {
			if (signal?.aborted || (error.status >= 400 && error.status < 500)) throw error;
		}

		// The server may have committed before the reply was lost. Only repeat the read.
		try {
			await this.snapshot(id, signal);
		} catch (error) {
			if (error.status === 404 && error.missingId === id) return;
			throw new Error('Could not confirm deletion. Refresh the list before trying again.');
		}
		throw new Error('The event is still on the site. Refresh the list and review it before deleting again.');
	}

	detail(id, signal) {
		return this.#request({ action: 'detail', id }, signal);
	}

	async combine(id, draft, signal) {
		const result = await this.#request({ action: 'combine', id }, signal, draft);
		if (result?.id === id && result.part === draft.part) {
			if (!draft.replace && typeof result.confirmReplace === 'string' && /^[a-f0-9]{64}$/.test(result.confirmReplace)
				&& !Object.hasOwn(result, 'pages')) return result;
			if (Number.isInteger(result.pages) && result.pages > 0 && result.replaced === Boolean(draft.replace)
				&& !Object.hasOwn(result, 'confirmReplace')) return result;
		}
		throw new Error('Could not confirm the combined PDF. Check the event files before trying again.');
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

	async snapshot(id, signal) {
		const { event } = await this.#request({ action: 'editor', id }, signal);
		if (event?.id !== id || !event.revision || !Array.isArray(event.roles) || !Array.isArray(event.hymns)) {
			throw new Error('Could not load the latest event details.');
		}
		return event;
	}

	async editorData(id, signal) {
		const event = id === null ? null : await this.snapshot(id, signal);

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
		const combining = parameters.action === 'combine';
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
			const checkAccess = response.status === 403 && (draft || parameters.action === 'editor');
			if ((response.status === 401 || checkAccess) && !signal?.aborted) {
				const restored = await this.#refreshSession();
				if (restored && !draft) response = await fetch(url, options);
				if (restored && parameters.action === 'delete') {
					throw new Error('Your session was refreshed. Review the event again before deleting.');
				}
				if (restored && combining) throw new Error('Your session was refreshed. Review the scores and try again.');
				if (restored && draft) throw new Error(syncing
					? 'Your session was refreshed. Please retry calendar sync.'
					: 'Your session was refreshed. Please save again.');
			}
			data = await response.json();
		} catch (error) {
			if (parameters.action === 'delete') {
				if ([401, 403].includes(response?.status)) error.status = response.status;
				throw error;
			}
			if (draft && [401, 403].includes(response?.status)) throw error;
			if (combining) throw new Error('Could not confirm the combined PDF. Check the event files before trying again.');
			if (syncing) throw new Error('Could not confirm the calendar update. Please retry.');
			if (draft) throw new Error('Could not confirm the save. Check the event list before trying again.');
			throw new Error('Could not reach the choir events service.');
		}
		if (!response.ok) {
			const error = new Error(data?.error ?? 'Could not load choir events.');
			error.status = response.status;
			error.missingId = data?.missingId;
			throw error;
		}
		return data;
	}
}
