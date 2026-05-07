import { escapeHtml, formatDateTime } from "../js/utils.js";

export function renderStreamView(state) {
	const sorted = [...state.visibleTasks].sort((a, b) => {
		const aDate = a.due_date ? new Date(a.due_date) : new Date(0);
		const bDate = b.due_date ? new Date(b.due_date) : new Date(0);
		return aDate - bDate;
	});

	const rows = sorted.map((task) => {
		const projectName = state.projectNameById(task.project_id);
		const statusColor = task.status === "done" ? "var(--olive-500)" : task.status === "in_progress" ? "var(--rust-500)" : "var(--ink-500)";

		return `
			<div style="display: flex; align-items: center; gap: 1rem; padding: 0.7rem 0; border-bottom: 1px solid rgba(31,31,27,0.08);">
				<div style="width: 10px; height: 10px; border-radius: 50%; background: ${statusColor}; flex-shrink: 0;"></div>
				<div style="flex: 1; min-width: 0;">
					<div style="font-weight: 600;">${escapeHtml(task.title)}</div>
					<div class="muted" style="font-size: 0.8rem;">${escapeHtml(projectName)}${task.due_date ? " • Due " + formatDateTime(task.due_date) : ""}</div>
				</div>
				<span class="status-chip">${task.priority}</span>
				<span class="status-chip">${task.status}</span>
			</div>
		`;
	}).join("");

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Stream View</h2>
			<p class="muted">${sorted.length} task(s) sorted by due date</p>
			<div>${rows || "<p class='muted'>No tasks to display.</p>"}</div>
		</section>
	`;
}
