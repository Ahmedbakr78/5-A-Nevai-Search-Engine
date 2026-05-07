import { renderTaskCard } from "../components/task-card.js";

export function renderGridView(state) {
	const cards = state.visibleTasks
		.map((task) => renderTaskCard(task, state.projectNameById(task.project_id)))
		.join("");

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Grid View</h2>
			<p class="muted">${state.visibleTasks.length} task(s)</p>
			<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 0.8rem;">
				${cards || "<p class='muted'>No tasks match current filters.</p>"}
			</div>
		</section>
	`;
}
