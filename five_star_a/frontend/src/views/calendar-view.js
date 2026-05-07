function dayLabel(index) {
	return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][index];
}

export function renderCalendarView(state) {
	const buckets = new Map();
	state.visibleTasks.forEach((task) => {
		if (!task.due_date) return;
		const date = new Date(task.due_date);
		if (Number.isNaN(date.getTime())) return;
		const key = date.toISOString().slice(0, 10);
		const list = buckets.get(key) || [];
		list.push(task);
		buckets.set(key, list);
	});

	const now = new Date();
	const year = now.getFullYear();
	const month = now.getMonth();
	const firstDay = new Date(year, month, 1);
	const daysInMonth = new Date(year, month + 1, 0).getDate();
	const startPadding = firstDay.getDay();

	const cells = [];
	for (let i = 0; i < startPadding; i += 1) {
		cells.push('<div class="calendar-cell muted"></div>');
	}

	for (let day = 1; day <= daysInMonth; day += 1) {
		const key = new Date(year, month, day).toISOString().slice(0, 10);
		const tasks = buckets.get(key) || [];
		const taskRows = tasks
			.slice(0, 3)
			.map((task) => `<div class="calendar-task">${task.title}</div>`)
			.join("");
		const extra = tasks.length > 3 ? `<div class="calendar-task muted">+${tasks.length - 3} more</div>` : "";
		cells.push(`<div class="calendar-cell"><strong>${day}</strong>${taskRows}${extra}</div>`);
	}

	const header = Array.from({ length: 7 }, (_, i) => `<div class="calendar-cell-head">${dayLabel(i)}</div>`).join("");

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Calendar View</h2>
			<div class="calendar-grid-head">${header}</div>
			<div class="calendar-grid">${cells.join("")}</div>
		</section>
	`;
}
