function getUserWorkload(tasks, projects, projectNameById) {
	const userMap = {};
	tasks.forEach((task) => {
		const key = task.assigned_to || "unassigned";
		if (!userMap[key]) {
			userMap[key] = { key, label: key === "unassigned" ? "Unassigned" : key, tasks: [], total: 0, done: 0, overdue: 0 };
		}
		userMap[key].tasks.push(task);
		userMap[key].total += 1;
		if (task.status === "done") userMap[key].done += 1;
		const now = new Date();
		if (task.due_date && new Date(task.due_date) < now && task.status !== "done") {
			userMap[key].overdue += 1;
		}
	});
	return Object.values(userMap).sort((a, b) => b.total - a.total);
}

export function renderWorkloadView(state) {
	const workload = getUserWorkload(state.visibleTasks, state.projects, state.projectNameById);

	const bars = workload.map((user) => {
		const pct = user.total > 0 ? Math.round((user.done / user.total) * 100) : 0;
		const barColor = pct >= 70 ? "var(--olive-500)" : pct >= 40 ? "var(--sky-300)" : "var(--rust-500)";

		return `
			<div style="padding: 0.7rem 0; border-bottom: 1px solid rgba(31,31,27,0.08);">
				<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.4rem;">
					<strong>${user.label === "unassigned" ? "Unassigned" : user.label.slice(0, 10) + "..."}</strong>
					<span class="muted" style="font-size: 0.8rem;">${user.total} tasks • ${user.overdue} overdue</span>
				</div>
				<div style="height: 8px; background: rgba(31,31,27,0.08); border-radius: 4px; overflow: hidden;">
					<div style="height: 100%; width: ${pct}%; background: ${barColor}; transition: width 300ms;"></div>
				</div>
				<div class="muted" style="font-size: 0.75rem; margin-top: 0.2rem;">${pct}% complete</div>
			</div>
		`;
	}).join("");

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Workload View</h2>
			<p class="muted">${workload.length} assignee(s)</p>
			<div>${bars || "<p class='muted'>No task assignments to analyze.</p>"}</div>
		</section>
	`;
}
