export function renderNavbar(state) {
	const displayName = state.user?.full_name || state.user?.username || "Unknown";
	const role = state.user?.role || "user";
	const openGoals = (state.focus?.goals || []).filter((goal) => !goal.is_completed).length;
	const pomodoroText = state.focus?.activePomodoro ? "Pomodoro Running" : "No Active Pomodoro";
	const unreadNotifications = state.notifications?.unread || 0;
	const isConnected = Boolean(state.notifications?.connected);
	const notificationLabel = unreadNotifications > 0 ? `Notifications (${unreadNotifications})` : "Notifications";
	const connectionLabel = isConnected ? "Realtime connected" : "Realtime reconnecting";

	const serverOnline = state.server?.online || false;
	const serverLatency = state.server?.latency || 0;
	const serverChecking = state.server?.checking || false;
	const serverStatusClass = serverChecking ? "checking" : serverOnline ? "online" : "offline";
	const serverStatusText = serverChecking ? "Checking..." : serverOnline ? `Online (${serverLatency}ms)` : "Offline";

	const themeIcon = state.theme === "dark" ? "" : "";
	const themeLabel = state.theme === "dark" ? "Light Mode" : "Dark Mode";

	return `
		<div class="topbar">
			<div>
				<h1 class="brand-mark">5*A</h1>
				<p class="muted">Live workspace connected to backend data</p>
				<p class="muted">${openGoals} open goal(s) • ${pomodoroText}</p>
				<p class="muted">${connectionLabel}</p>
			</div>
			<div class="stack topbar-actions" style="grid-auto-flow: column; align-items: center; gap: 0.5rem;">
				<span class="pill">${displayName}</span>
				<span class="pill">${role}</span>
				<div class="server-status-indicator" title="Server connection status">
					<div class="server-status-dot ${serverStatusClass}"></div>
					<span class="server-status-text">${serverStatusText}</span>
				</div>
				<button class="btn btn-soft" id="theme-toggle-btn" type="button" title="${themeLabel}"></button>
				<button class="btn btn-soft" id="open-search-btn" type="button" title="Open 5A Search">5*A</button>
				<button class="btn btn-soft" id="export-tasks-btn" type="button" title="Export Tasks"> Export</button>
				<button class="btn btn-soft" id="open-notifications-btn" type="button">${notificationLabel}</button>
				<button class="btn btn-soft" id="refresh-data-btn" type="button">Refresh</button>
				<button class="btn btn-soft" id="run-recurrence-btn" type="button">Run Recurrence</button>
				<button class="btn btn-soft" id="create-project-btn" type="button">New Project</button>
				<button class="btn btn-soft" id="create-goal-btn" type="button">New Goal</button>
				<button class="btn btn-soft" id="start-pomodoro-btn" type="button">Start Pomodoro</button>
				<button class="btn btn-primary" id="quick-add-btn" type="button">Quick Add Task</button>
				<button class="btn btn-soft" id="logout-btn" type="button">Logout</button>
			</div>
		</div>
	`;
}
