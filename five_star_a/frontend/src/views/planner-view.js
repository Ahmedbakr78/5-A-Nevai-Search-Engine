function getWeekDates() {
	const today = new Date();
	const dayOfWeek = today.getDay();
	const start = new Date(today);
	start.setDate(today.getDate() - dayOfWeek);
	const dates = [];
	for (let i = 0; i < 7; i += 1) {
		const d = new Date(start);
		d.setDate(start.getDate() + i);
		dates.push(d);
	}
	return dates;
}

function formatDateShort(date) {
	return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function getDayName(date) {
	return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getDay()];
}

export function renderPlannerView(state) {
	const weekDates = getWeekDates();
	const today = new Date().toISOString().slice(0, 10);

	const days = weekDates.map((date) => {
		const key = date.toISOString().slice(0, 10);
		const isToday = key === today;
		const dayTasks = state.visibleTasks.filter((task) => {
			if (!task.due_date) return false;
			return new Date(task.due_date).toISOString().slice(0, 10) === key;
		});

		const taskRows = dayTasks
			.slice(0, 5)
			.map((task) => `<div class="calendar-task">${task.title}</div>`)
			.join("");
		const extra = dayTasks.length > 5 ? `<div class="calendar-task muted">+${dayTasks.length - 5} more</div>` : "";

		return `
			<div class="kanban-column" style="${isToday ? "border: 2px solid var(--rust-500);" : ""}">
				<h4 style="${isToday ? "color: var(--rust-500);" : ""}">${getDayName(date)} ${formatDateShort(date)}${isToday ? " (Today)" : ""}</h4>
				<p class="muted" style="font-size: 0.8rem;">${dayTasks.length} task(s)</p>
				${taskRows}${extra}
				${!dayTasks.length ? "<p class='muted' style='font-size: 0.8rem;'>No tasks</p>" : ""}
			</div>
		`;
	}).join("");

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Planner View — This Week</h2>
			<div class="kanban">${days}</div>
		</section>
	`;
}
