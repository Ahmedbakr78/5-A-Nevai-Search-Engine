function renderTaskTitles(tasks) {
	if (!tasks.length) {
		return "<p class='muted'>No tasks</p>";
	}

	return tasks
		.slice(0, 8)
		.map((task) => `<div class="matrix-item">${task.title}</div>`)
		.join("");
}

export function renderMatrixView(state) {
	const urgentImportant = state.visibleTasks.filter((task) => task.urgency >= 7 && task.importance >= 7);
	const importantNotUrgent = state.visibleTasks.filter((task) => task.urgency < 7 && task.importance >= 7);
	const urgentLessImportant = state.visibleTasks.filter((task) => task.urgency >= 7 && task.importance < 7);
	const later = state.visibleTasks.filter((task) => task.urgency < 7 && task.importance < 7);

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Matrix View</h2>
			<div class="matrix">
				<div class="quadrant"><strong>Urgent + Important</strong>${renderTaskTitles(urgentImportant)}</div>
				<div class="quadrant"><strong>Important + Not Urgent</strong>${renderTaskTitles(importantNotUrgent)}</div>
				<div class="quadrant"><strong>Urgent + Less Important</strong>${renderTaskTitles(urgentLessImportant)}</div>
				<div class="quadrant"><strong>Later / Delegate</strong>${renderTaskTitles(later)}</div>
			</div>
		</section>
	`;
}
