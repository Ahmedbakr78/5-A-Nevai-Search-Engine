import { renderTaskCard } from "../components/task-card.js";

export function renderKanbanView(state) {
	const columns = {
		todo: state.visibleTasks.filter((task) => task.status === "todo"),
		in_progress: state.visibleTasks.filter((task) => task.status === "in_progress"),
		done: state.visibleTasks.filter((task) => task.status === "done"),
	};

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Kanban View</h2>
			<div class="kanban">
				<div class="kanban-column">
					<h4>To Do</h4>
					${columns.todo.map((task) => renderTaskCard(task, state.projectNameById(task.project_id))).join("") || "<p class='muted'>Empty</p>"}
				</div>
				<div class="kanban-column">
					<h4>In Progress</h4>
					${columns.in_progress.map((task) => renderTaskCard(task, state.projectNameById(task.project_id))).join("") || "<p class='muted'>Empty</p>"}
				</div>
				<div class="kanban-column">
					<h4>Done</h4>
					${columns.done.map((task) => renderTaskCard(task, state.projectNameById(task.project_id))).join("") || "<p class='muted'>Empty</p>"}
				</div>
			</div>
		</section>
	`;
}
