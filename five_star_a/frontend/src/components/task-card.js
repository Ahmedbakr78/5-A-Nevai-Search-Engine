import { escapeHtml, formatDate } from "../js/utils.js";

function statusAction(task) {
	if (task.status === "todo") {
		return `<button class="btn btn-soft btn-xs" data-task-action="status" data-task-id="${task.id}" data-next-status="in_progress" type="button">Start</button>`;
	}

	if (task.status === "in_progress") {
		return `<button class="btn btn-soft btn-xs" data-task-action="status" data-task-id="${task.id}" data-next-status="done" type="button">Done</button>`;
	}

	return `<button class="btn btn-soft btn-xs" data-task-action="status" data-task-id="${task.id}" data-next-status="todo" type="button">Reopen</button>`;
}

export function renderTaskCard(task, projectName = "Unknown") {
	const dueLabel = task.due_date ? formatDate(task.due_date) : "No due date";
	const locationLine = task.location ? `<p class="muted">Location: ${escapeHtml(task.location)}</p>` : "";
	const recurrenceLine = task.recurrence_rule
		? `<p class="muted">Recurs: ${escapeHtml(task.recurrence_rule)}</p>`
		: "";

	return `
		<article class="task-card" data-task-card-id="${task.id}">
			<h4>${escapeHtml(task.title)}</h4>
			<p class="muted">Project: ${escapeHtml(projectName)}</p>
			<p class="muted">Due ${dueLabel}</p>
			${task.description ? `<p>${escapeHtml(task.description)}</p>` : ""}
			${locationLine}
			${recurrenceLine}
			<div class="stack" style="grid-auto-flow: column; justify-content: space-between; align-items: center;">
				<span class="status-chip">${escapeHtml(task.status)}</span>
				<span class="status-chip">${escapeHtml(task.priority)}</span>
			</div>
			<div class="stack" style="grid-auto-flow: column; gap:.4rem; margin-top:.5rem; justify-content:flex-end;">
				${statusAction(task)}
				<button class="btn btn-soft btn-xs" data-task-action="delete" data-task-id="${task.id}" type="button">Delete</button>
			</div>
		</article>
	`;
}
