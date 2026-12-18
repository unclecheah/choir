const voiceNames = { D: 'Descant', S: 'Soprano', A: 'Alto', T: 'Tenor', B: 'Bass' };

function element(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text) node.textContent = text;
	return node;
}

function link(text, url, className) {
	const anchor = element('a', className, text);
	anchor.href = url;
	anchor.target = '_blank';
	anchor.rel = 'noopener noreferrer';
	return anchor;
}

function voiceLabel(part) {
	return part ? part.match(/[DSATB][12]?/g).map(voice => `${voiceNames[voice[0]]}${voice.slice(1)}`).join(' + ') : 'General recording';
}

function detailSection(title, iconName, content) {
	const section = element('section', 'event-section');
	const heading = element('h3', 'event-section__title');
	const icon = element('i', `bi ${iconName}`);
	icon.setAttribute('aria-hidden', 'true');
	heading.append(icon, title);
	section.append(heading, content);
	return section;
}

export class EventDetails {
	render(event) {
		const content = document.createDocumentFragment();
		if (event.note?.trim()) content.append(detailSection('NOTES', 'bi-journal-text', element('p', 'event-note', event.note)));
		if (event.roles.length) content.append(this.#roles(event.roles));
		if (event.hymns.length) content.append(this.#hymns(event.hymns));
		if (event.files?.length) content.append(this.#files(event.files));
		if (!content.hasChildNodes()) content.append(element('p', 'text-body-secondary mb-0', 'No details are available for this event.'));
		return content;
	}

	#files(files) {
		const links = element('div', 'event-files');
		for (const { label, url } of files) {
			const file = link(label, url, 'event-action event-file');
			const pdf = file.pathname.endsWith('.pdf');
			const icon = element('i', pdf ? 'bi bi-file-earmark-pdf' : 'bi bi-file-earmark-ppt');
			icon.setAttribute('aria-hidden', 'true');
			file.prepend(icon);
			file.title = pdf ? 'Open PDF in a new tab' : 'Open PowerPoint slides';
			links.append(file);
		}
		return detailSection('EVENT FILES', 'bi-folder2-open', links);
	}

	#roles(roles) {
		const table = element('table', 'event-table event-roles');
		table.setAttribute('role', 'table');
		const body = table.createTBody();
		for (const { role, person } of roles) {
			const row = body.insertRow();
			const name = element('th', '', role);
			name.scope = 'row';
			row.append(name);
			row.insertCell().textContent = person ?? '';
		}
		const frame = element('div', 'event-table-frame');
		frame.append(table);
		return detailSection('ROLES', 'bi-people', frame);
	}

	#hymns(hymns) {
		const table = element('table', 'event-table event-hymns');
		table.setAttribute('role', 'table');
		const labels = table.createTHead().insertRow();
		for (const label of ['Type', 'Title', 'Media']) {
			const heading = element('th', '', label);
			heading.scope = 'col';
			labels.append(heading);
		}
		const body = table.createTBody();
		for (const hymn of hymns) {
			const row = body.insertRow();
			const type = element('th', '', hymn.type);
			type.scope = 'row';
			row.append(type);
			const titleCell = row.insertCell();
			const media = row.insertCell();
			const title = hymn.title;
			if (!title?.trim()) continue;
			if (hymn.score) {
				const score = link('', hymn.score, 'hymn-score score-link');
				const icon = element('i', 'bi bi-file-earmark-pdf');
				icon.setAttribute('data-preview-icon', '');
				icon.setAttribute('aria-hidden', 'true');
				score.append(icon, title);
				titleCell.append(score);
			} else {
				titleCell.append(element('span', 'text-body-secondary', title));
			}
			media.append(hymn.recordings?.length ? this.#recordings(hymn.recordings) : element('span', 'text-body-secondary', '—'));
		}
		const frame = element('div', 'event-table-frame');
		frame.append(table);
		return detailSection('HYMNS', 'bi-music-note-beamed', frame);
	}

	#recordings(recordings) {
		const media = element('div', 'hymn-media');
		const player = element('audio', 'hymn-media__audio');
		player.controls = true;
		player.preload = 'none';
		const picker = element('div', 'hymn-media__parts');
		const links = element('div', 'hymn-media__links');
		const label = element('span', 'hymn-media__label');
		const headphones = element('i', 'bi bi-headphones');
		headphones.setAttribute('aria-hidden', 'true');
		const voice = element('span');
		label.append(headphones, voice);
		const buttons = recordings.map(recording => {
			const button = element('button', 'btn btn-outline-secondary btn-sm', recording.part || 'All');
			button.type = 'button';
			button.title = voiceLabel(recording.part);
			button.setAttribute('aria-label', button.title);
			if (recordings.length > 1) picker.append(button);
			return button;
		});
		let active;
		function select(index) {
			if (active === index) return;
			active = index;
			const { part, sources, urls } = recordings[index];
			const name = voiceLabel(part);
			buttons.forEach((button, position) => button.setAttribute('aria-pressed', String(index === position)));
			voice.textContent = name;
			player.pause();
			player.hidden = !sources.length;
			player.setAttribute('aria-label', name);
			player.replaceChildren(...sources.map(url => {
				const source = document.createElement('source');
				source.src = url;
				return source;
			}));
			if (sources.length || player.currentSrc) player.load();
			links.replaceChildren(...urls.map((url, position) => {
				const text = urls.length === 1 ? 'Open recording' : `Open recording ${position + 1}`;
				const description = `${text} (${name})`;
				const anchor = link(part ? text : '', url, part ? '' : 'btn btn-outline-secondary btn-sm hymn-media__link-icon');
				anchor.setAttribute('aria-label', description);
				if (!part) {
					const icon = element('i', 'bi bi-box-arrow-up-right');
					icon.setAttribute('aria-hidden', 'true');
					anchor.title = description;
					anchor.append(icon);
				}
				return anchor;
			}));
		}
		buttons.forEach((button, index) => button.addEventListener('click', () => select(index)));
		select(0);
		picker.append(label);
		media.append(picker, player, links);
		return media;
	}
}
