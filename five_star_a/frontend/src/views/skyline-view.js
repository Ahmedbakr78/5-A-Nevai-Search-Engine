function groupByDate(tasks) {
	const groups = {};
	tasks.forEach((task) => {
		if (!task.due_date) {
			if (!groups["No Date"]) groups["No Date"] = [];
			groups["No Date"].push(task);
			return;
		}
		const key = new Date(task.due_date).toISOString().slice(0, 10);
		if (!groups[key]) groups[key] = [];
		groups[key].push(task);
	});
	return groups;
}

export function renderSkylineView(state) {
	const groups = groupByDate(state.visibleTasks);
	const sortedKeys = Object.keys(groups).sort();

	const rows = sortedKeys.map((key) => {
		const dayTasks = groups[key];
		const dateLabel = key === "No Date" ? "No Date" : key;
		const tasksHtml = dayTasks
			.slice(0, 8)
			.map((task) => `<span class="status-chip" style="margin: 0.15rem;">${task.title}</span>`)
			.join("");
		const extra = dayTasks.length > 8 ? `<span class="muted">+${dayTasks.length - 8} more</span>` : "";

		return `
			<div style="display: flex; align-items: flex-start; gap: 1rem; padding: 0.6rem 0; border-bottom: 1px solid rgba(31,31,27,0.08);">
				<div style="min-width: 100px; font-weight: 600;">${dateLabel}</div>
				<div style="flex: 1;">
					${tasksHtml}${extra}
					${!dayTasks.length ? '<span class="muted">No tasks</span>' : ''}
				</div>
				<div class="muted" style="font-size: 0.8rem; min-width: 60px; text-align: right;">${dayTasks.length}</div>
			</div>
		`;
	}).join("");

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Skyline View</h2>
			<p class="muted">${sortedKeys.length} day(s) with tasks</p>
			<div>${rows || "<p class='muted'>No tasks to display.</p>"}</div>
		</section>
	`;
}
