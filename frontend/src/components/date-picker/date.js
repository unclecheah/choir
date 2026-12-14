const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const today = new Intl.DateTimeFormat('en-CA', {
	timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function singaporeToday() {
	const parts = Object.fromEntries(today.formatToParts().map(({ type, value }) => [type, value]));
	return `${parts.year}-${parts.month}-${parts.day}`;
}

export function validTime(time) {
	return typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time);
}

export function displayDate(iso) {
	const [year, month, day] = iso.split('-');
	return `${day} ${months[Number(month) - 1]} ${year}`;
}

// Only use UTC for calendar arithmetic. The typed time stays in Singapore wall time.
export function parseDate(value, withTime) {
	const parts = value.trim().split(/\s+/);
	if (parts.length !== (withTime ? 4 : 3)) return null;
	const [day, name, year, time] = parts;
	const month = months.findIndex(item => item.toLowerCase() === name.toLowerCase());
	if (!/^\d{1,2}$/.test(day) || month < 0 || !/^[1-9]\d{3}$/.test(year)) return null;
	const date = new Date(Date.UTC(Number(year), month, Number(day)));
	if (date.getUTCMonth() !== month || (withTime && !validTime(time))) return null;
	return { date: date.toISOString().slice(0, 10), time };
}
