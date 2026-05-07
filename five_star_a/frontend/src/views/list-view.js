import { renderTaskCard } from "../components/task-card.js";
import { renderWidgets } from "../components/widgets.js";

export function renderListView(state) {
	const cards = state.visibleTasks
		.map((task) => renderTaskCard(task, state.projectNameById(task.project_id)))
		.join("");
	const countText = `${state.visibleTasks.length} of ${state.tasks.length} task(s)`;

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">List View</h2>
			<p class="muted">${countText}</p>
			<div class="stack">${cards || "<p class='muted'>No tasks match current filters.</p>"}</div>
			${renderWidgets(state)}
		</section>
	`;
}
