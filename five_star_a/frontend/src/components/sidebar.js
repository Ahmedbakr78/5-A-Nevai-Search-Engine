const LINKS = [
	{ key: "list", label: "List View" },
	{ key: "kanban", label: "Kanban" },
	{ key: "grid", label: "Grid" },
	{ key: "calendar", label: "Calendar" },
	{ key: "planner", label: "Planner" },
	{ key: "skyline", label: "Skyline" },
	{ key: "stream", label: "Stream" },
	{ key: "matrix", label: "Matrix" },
	{ key: "workload", label: "Workload" },
	{ key: "map", label: "Map" },
];

export function renderSidebar(state) {
	const links = LINKS.map(
		(link) =>
			`<a href="#" class="side-link ${link.key === state.activeView ? "active" : ""}" data-view="${link.key}">${link.label}</a>`,
	).join("");

	const projectOptions = [
		`<option value="all" ${state.activeProjectId === "all" ? "selected" : ""}>All Projects</option>`,
		...state.projects.map(
			(project) => `<option value="${project.id}" ${state.activeProjectId === project.id ? "selected" : ""}>${project.name}</option>`,
		),
	].join("");

	const statusOptions = ["all", "todo", "in_progress", "done"]
		.map(
			(status) =>
				`<option value="${status}" ${state.filters.status === status ? "selected" : ""}>${status}</option>`,
		)
		.join("");

	const priorityOptions = ["all", "low", "medium", "high", "urgent"]
		.map(
			(priority) =>
				`<option value="${priority}" ${state.filters.priority === priority ? "selected" : ""}>${priority}</option>`,
		)
		.join("");

	const totalTasks = state.tasks?.length || 0;
	const todoTasks = state.tasks?.filter(t => t.status === "todo").length || 0;
	const inProgressTasks = state.tasks?.filter(t => t.status === "in_progress").length || 0;
	const completedTasks = state.tasks?.filter(t => t.status === "done").length || 0;
	const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

	const recentActivity = state.activity?.slice(0, 3) || [];
	const activityItems = recentActivity.length > 0
		? recentActivity.map(activity => {
			const time = new Date(activity.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
			const icon = activity.type === 'success' ? '' : activity.type === 'error' ? '' : '';
			return `
				<div class="activity-item">
					<span class="activity-icon">${icon}</span>
					<div class="activity-content">
						<div class="activity-text">${activity.description}</div>
						<div class="activity-time">${time}</div>
					</div>
				</div>
			`;
		}).join('')
		: '<p class="muted" style="font-size:0.8rem;">No recent activity</p>';

	return `
		<aside class="app-sidebar">
			<p class="muted">Views</p>
			<nav>${links}</nav>
			<hr style="margin: 1rem 0; border: 0; border-top: 1px solid rgba(31,31,27,0.14);" />
			<p class="muted">Filters</p>
			<div class="stack" style="gap:0.55rem;">
				<select id="project-filter" class="select-control">${projectOptions}</select>
				<select id="status-filter" class="select-control">${statusOptions}</select>
				<select id="priority-filter" class="select-control">${priorityOptions}</select>
				<input id="task-search" class="input-control" type="text" placeholder="Search tasks" value="${state.filters.search}" />
			</div>
			<hr style="margin: 1rem 0; border: 0; border-top: 1px solid rgba(31,31,27,0.14);" />
			<p class="muted">Statistics</p>
			<div class="stats-grid">
				<div class="stat-card">
					<div class="stat-value">${totalTasks}</div>
					<div class="stat-label">Total</div>
				</div>
				<div class="stat-card stat-todo">
					<div class="stat-value">${todoTasks}</div>
					<div class="stat-label">To Do</div>
				</div>
				<div class="stat-card stat-inprogress">
					<div class="stat-value">${inProgressTasks}</div>
					<div class="stat-label">In Progress</div>
				</div>
				<div class="stat-card stat-done">
					<div class="stat-value">${completedTasks}</div>
					<div class="stat-label">Completed</div>
				</div>
			</div>
			<div class="progress-bar-container" title="Completion rate: ${completionRate}%">
				<div class="progress-bar" style="width: ${completionRate}%;"></div>
			</div>
			<p class="muted" style="font-size:0.85rem; text-align:center; margin-top:0.5rem;">
				${completionRate}% completion rate
			</p>
			<hr style="margin: 1rem 0; border: 0; border-top: 1px solid rgba(31,31,27,0.14);" />
			<p class="muted">Recent Activity</p>
			<div class="activity-feed">
				${activityItems}
			</div>
			<button class="btn btn-soft btn-xs" id="view-all-activity-btn" type="button" style="width:100%; margin-top:0.5rem;">View All Activity</button>
			<hr style="margin: 1rem 0; border: 0; border-top: 1px solid rgba(31,31,27,0.14);" />
			<p class="muted">Shortcuts</p>
			<a class="side-link" href="../src/pages/tasks.html">Tasks Page</a>
			<a class="side-link" href="../src/pages/collections.html">Collections</a>
			<a class="side-link" href="../src/pages/settings.html">Settings</a>
		</aside>
	`;
}
