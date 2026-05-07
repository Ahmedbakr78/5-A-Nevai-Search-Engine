import { renderNavbar } from "../components/navbar.js";
import { renderSidebar } from "../components/sidebar.js";
import { openModal } from "../components/modals.js";
import { apiDelete, apiGet, apiPatch, apiPost, getApiBaseUrl } from "./api.js";
import { clearToken, login, register, storeToken } from "./auth.js";
import {
	addNotification,
	addTask,
	appState,
	getFilteredTasks,
	getProjectName,
	markAllNotificationsAsRead,
	markNotificationAsRead,
	removeTask,
	resetFocusData,
	resetNotificationsData,
	setActiveView,
	setActivePomodoro,
	setDashboard,
	setFilters,
	setFocusData,
	setGoals,
	setNotificationConnection,
	setNotificationsData,
	setPomodoroHistory,
	setProjectFilter,
	setProjects,
	setState,
	setTasks,
	setToken,
	setUser,
	setWeather,
	upsertGoal,
	upsertTask,
	setTheme,
	applyTheme,
	toggleTheme,
	addActivity,
	loadActivity,
} from "./state.js";
import { renderListView } from "../views/list-view.js";
import { renderKanbanView } from "../views/kanban-view.js";
import { renderCalendarView } from "../views/calendar-view.js";
import { renderMatrixView } from "../views/matrix-view.js";
import { renderMapView } from "../views/map-view.js";
import { checkHealth } from "./api.js";
import { setServerStatus } from "./state.js";
import { exportTasksToCSV, exportTasksToJSON, initKeyboardShortcuts, registerKeyboardShortcut } from "./utils.js";

const viewRenderers = {
	list: renderListView,
	kanban: renderKanbanView,
	calendar: renderCalendarView,
	matrix: renderMatrixView,
	map: renderMapView,
};

let notificationsSocket = null;
let notificationsPingInterval = null;
let healthCheckInterval = null;
let wasServerOffline = false;

async function checkServerHealth() {
	setServerStatus({ checking: true });

	try {
		const result = await checkHealth();
		const wasOffline = wasServerOffline;

		setServerStatus({
			online: result.online,
			latency: result.latency,
			lastChecked: new Date().toISOString(),
			checking: false,
		});

		if (!result.online) {
			wasServerOffline = true;
			console.warn('Server is offline:', result.error);
		} else {
			if (wasOffline && appState.token) {
				console.log('Server connection restored! Refreshing data...');
				wasServerOffline = false;

				try {
					await loadWorkspaceData();
					renderApp();
				} catch (error) {
					console.error('Failed to reload after reconnection:', error);
				}
			} else if (appState.token) {
				wasServerOffline = false;
			}
		}
	} catch (error) {
		setServerStatus({
			online: false,
			latency: 0,
			checking: false,
		});
		wasServerOffline = true;
		console.error('Health check failed:', error);
	}
}

function startHealthMonitoring() {
	checkServerHealth();

	if (healthCheckInterval) {
		clearInterval(healthCheckInterval);
	}
	healthCheckInterval = setInterval(checkServerHealth, 10000);
}

function stopHealthMonitoring() {
	if (healthCheckInterval) {
		clearInterval(healthCheckInterval);
		healthCheckInterval = null;
	}
}

function currentToken() {
	return appState.token;
}

function closeNotificationSocket() {
	if (notificationsPingInterval) {
		clearInterval(notificationsPingInterval);
		notificationsPingInterval = null;
	}

	if (notificationsSocket) {
		notificationsSocket.onopen = null;
		notificationsSocket.onmessage = null;
		notificationsSocket.onclose = null;
		notificationsSocket.onerror = null;
		notificationsSocket.close();
		notificationsSocket = null;
	}

	setNotificationConnection(false);
}

function getNotificationSocketUrl() {
	const wsBase = getApiBaseUrl().replace(/^http/i, "ws").replace(/\/$/, "");
	return `${wsBase}/notifications/stream?token=${encodeURIComponent(currentToken())}`;
}

function connectNotificationSocket() {
	if (!currentToken()) {
		closeNotificationSocket();
		return;
	}

	if (notificationsSocket && (notificationsSocket.readyState === WebSocket.OPEN || notificationsSocket.readyState === WebSocket.CONNECTING)) {
		return;
	}

	const socket = new WebSocket(getNotificationSocketUrl());
	notificationsSocket = socket;

	socket.onopen = () => {
		setNotificationConnection(true);
		if (notificationsPingInterval) {
			clearInterval(notificationsPingInterval);
		}
		notificationsPingInterval = setInterval(() => {
			if (socket.readyState === WebSocket.OPEN) {
				socket.send("ping");
			}
		}, 15000);
		renderApp();
	};

	socket.onmessage = (event) => {
		if (!event.data || typeof event.data !== "string") {
			return;
		}
		if (event.data === "pong") {
			return;
		}

		try {
			const payload = JSON.parse(event.data);
			if (payload?.type === "notification" && payload?.data?.id) {
				addNotification(payload.data);
				renderApp();
			}
		} catch {
		}
	};

	socket.onclose = () => {
		setNotificationConnection(false);
		if (notificationsPingInterval) {
			clearInterval(notificationsPingInterval);
			notificationsPingInterval = null;
		}
		notificationsSocket = null;
		renderApp();

		if (currentToken()) {
			window.setTimeout(connectNotificationSocket, 2500);
		}
	};

	socket.onerror = () => {
		setNotificationConnection(false);
	};
}

function clearSessionState() {
	clearToken();
	setToken(null);
	setUser(null);
	setProjects([]);
	setTasks([]);
	setDashboard(null);
	resetFocusData();
	resetNotificationsData();
	closeNotificationSocket();
	stopHealthMonitoring();
	wasServerOffline = false;
	setState({ error: "", loading: false, activeProjectId: "all" });
}

async function refreshDashboardSummary() {
	const summary = await apiGet("/views/dashboard/summary", currentToken());
	setDashboard(summary);
}

async function refreshNotifications() {
	const payload = await apiGet("/notifications?limit=50", currentToken());
	setNotificationsData({
		items: payload.notifications || [],
		total: payload.total || 0,
		unread: payload.unread || 0,
		connected: appState.notifications.connected,
	});
}

function getUserCoordinates() {
	return new Promise((resolve) => {
		if (!navigator.geolocation) {
			resolve(null);
			return;
		}

		navigator.geolocation.getCurrentPosition(
			(position) => {
				resolve({
					latitude: position.coords.latitude,
					longitude: position.coords.longitude,
				});
			},
			() => resolve(null),
			{ timeout: 6000, maximumAge: 300000 },
		);
	});
}

async function loadFocusData() {
	const [goals, activePomodoro, pomodoroHistory] = await Promise.all([
		apiGet("/focus/goals?include_completed=true", currentToken()),
		apiGet("/focus/pomodoro/active", currentToken()),
		apiGet("/focus/pomodoro/history?limit=20", currentToken()),
	]);

	setFocusData({
		weather: null,
		goals,
		activePomodoro,
		pomodoroHistory,
	});

	const coords = await getUserCoordinates();
	if (!coords) {
		return;
	}

	try {
		const weather = await apiGet(
			`/focus/weather?latitude=${encodeURIComponent(coords.latitude)}&longitude=${encodeURIComponent(coords.longitude)}`,
			currentToken(),
		);
		setWeather(weather);
	} catch {
		setWeather(null);
	}
}

async function loadWorkspaceData() {
	setState({ loading: true, error: "" });
	try {
		const [user, projectsPayload, tasksPayload, summary, notificationsPayload] = await Promise.all([
			apiGet("/users/me", currentToken()),
			apiGet("/projects?page=1&page_size=200", currentToken()),
			apiGet("/tasks?limit=500", currentToken()),
			apiGet("/views/dashboard/summary", currentToken()),
			apiGet("/notifications?limit=50", currentToken()),
		]);

		setUser(user);
		setProjects(projectsPayload.projects || []);
		setTasks(tasksPayload.tasks || []);
		setDashboard(summary);
		setNotificationsData({
			items: notificationsPayload.notifications || [],
			total: notificationsPayload.total || 0,
			unread: notificationsPayload.unread || 0,
			connected: appState.notifications.connected,
		});

		if (
			appState.activeProjectId !== "all" &&
			!(projectsPayload.projects || []).some((project) => project.id === appState.activeProjectId)
		) {
			setProjectFilter("all");
		}

		await loadFocusData();
	} catch (error) {
		if (error.status === 401) {
			clearSessionState();
			renderAuth("Session expired. Please sign in again.");
			return;
		}

		if (error.networkError) {
			setState({
				error: "Cannot connect to backend server. Please ensure the backend is running on http://localhost:8000"
			});
		} else {
			setState({ error: error.message || "Failed to load workspace data." });
		}
	} finally {
		setState({ loading: false });
	}
}

function renderApp() {
	if (!appState.token) {
		renderAuth();
		return;
	}

	const app = document.getElementById("app");
	const renderView = viewRenderers[appState.activeView] || renderListView;
	const visibleTasks = getFilteredTasks();
	const viewState = {
		...appState,
		visibleTasks,
		projectNameById: getProjectName,
	};

	const serverOfflineWarning = !appState.server.online && !appState.server.checking
		? `<div class="server-offline-banner">
				<strong> Server Offline</strong>
				<p class="muted" style="margin: 0.3rem 0 0;">Cannot connect to backend. Please check if the server is running.</p>
		   </div>`
		: "";

	app.innerHTML = `
		<div class="app-shell">
			${renderSidebar(appState)}
			<main class="app-main stack">
				${renderNavbar(appState)}
				${serverOfflineWarning}
				${appState.error ? `<p class="error-banner">${appState.error}</p>` : ""}
				${appState.loading ? `<p class="muted">Loading live data...</p>` : renderView(viewState)}
			</main>
		</div>
	`;

	bindEvents();
	initKeyboardShortcuts();
}

function renderAuth(message = "") {
	const app = document.getElementById("app");
	app.innerHTML = `
		<section class="auth-shell">
			<article class="auth-card stack">
				<h1 class="brand-mark">5*A</h1>
				<p class="muted">Sign in with real account data stored in backend.</p>
				${message ? `<p class="error-banner">${message}</p>` : ""}
				<form id="auth-login-form" class="stack">
					<input class="input-control" name="username" placeholder="Username or email" required />
					<input class="input-control" name="password" type="password" placeholder="Password" required />
					<button class="btn btn-primary" type="submit">Login</button>
				</form>
				<hr style="border:0; border-top:1px solid rgba(31,31,27,.2); width:100%;" />
				<form id="auth-register-form" class="stack">
					<input class="input-control" name="full_name" placeholder="Full name" />
					<input class="input-control" name="email" type="email" placeholder="Email" required />
					<input class="input-control" name="username" placeholder="Username" required />
					<input class="input-control" name="password" type="password" placeholder="Password" required />
					<button class="btn btn-soft" type="submit">Register & Login</button>
				</form>
			</article>
		</section>
	`;

	bindAuthEvents();
}

function bindAuthEvents() {
	document.getElementById("auth-login-form")?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		try {
			const result = await login(form.get("username"), form.get("password"));
			storeToken(result.access_token);
			setToken(result.access_token);
			await loadWorkspaceData();
			connectNotificationSocket();
			renderApp();
		} catch (error) {
			renderAuth(error.message || "Login failed");
		}
	});

	document.getElementById("auth-register-form")?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const payload = {
			email: String(form.get("email") || "").trim(),
			username: String(form.get("username") || "").trim(),
			password: String(form.get("password") || ""),
			confirm_password: String(form.get("password") || ""),
			full_name: String(form.get("full_name") || "").trim() || null,
		};

		try {
			const result = await register(payload);
			storeToken(result.token.access_token);
			setToken(result.token.access_token);
			await loadWorkspaceData();
			connectNotificationSocket();
			renderApp();
		} catch (error) {
			renderAuth(error.message || "Registration failed");
		}
	});
}

function bindEvents() {
	document.querySelectorAll("[data-view]").forEach((element) => {
		element.addEventListener("click", (event) => {
			event.preventDefault();
			const target = event.currentTarget;
			const view = target?.getAttribute("data-view");
			if (!view) return;
			setActiveView(view);
			renderApp();
		});
	});

	document.getElementById("project-filter")?.addEventListener("change", (event) => {
		setProjectFilter(event.target.value);
		renderApp();
	});

	document.getElementById("status-filter")?.addEventListener("change", (event) => {
		setFilters({ status: event.target.value });
		renderApp();
	});

	document.getElementById("priority-filter")?.addEventListener("change", (event) => {
		setFilters({ priority: event.target.value });
		renderApp();
	});

	document.getElementById("task-search")?.addEventListener("input", (event) => {
		setFilters({ search: event.target.value || "" });
		renderApp();
	});

	document.getElementById("refresh-data-btn")?.addEventListener("click", async () => {
		await loadWorkspaceData();
		renderApp();
	});

	document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
		toggleTheme();
		renderApp();
	});

	document.getElementById("open-notifications-btn")?.addEventListener("click", () => {
		openNotificationsModal();
	});

	document.getElementById("open-search-btn")?.addEventListener("click", () => {
		window.open(
			"http://127.0.0.1:5173",
			"5A_Search",
			"width=1200,height=800,resizable=yes,scrollbars=yes,status=yes",
		);
	});

	document.getElementById("run-recurrence-btn")?.addEventListener("click", async () => {
		try {
			const result = await apiPost("/tasks/recurrence/run", null, currentToken());
			const latestTasks = await apiGet("/tasks?limit=500", currentToken());
			setTasks(latestTasks.tasks || []);
			await Promise.all([refreshDashboardSummary(), refreshNotifications()]);
			setState({ error: "" });
			openModal(
				"Recurrence Run",
				`<p class="muted">${result.count ? `Generated ${result.count} recurring task(s).` : "No recurring tasks needed generation."}</p>`,
			);
			renderApp();
		} catch (error) {
			setState({ error: error.message || "Could not run recurrence generation." });
			renderApp();
		}
	});

	document.getElementById("logout-btn")?.addEventListener("click", () => {
		clearSessionState();
		renderAuth("Logged out successfully.");
	});

	document.getElementById("export-tasks-btn")?.addEventListener("click", () => {
		openExportModal();
	});

	document.getElementById("create-project-btn")?.addEventListener("click", () => {
		openCreateProjectModal();
	});

	document.getElementById("create-goal-btn")?.addEventListener("click", () => {
		openCreateGoalModal();
	});

	document.getElementById("start-pomodoro-btn")?.addEventListener("click", () => {
		openStartPomodoroModal();
	});

	document.getElementById("quick-add-btn")?.addEventListener("click", () => {
		openQuickAddModal();
	});

	document.getElementById("view-all-activity-btn")?.addEventListener("click", () => {
		openActivityFeedModal();
	});

	document.querySelectorAll("[data-task-action]").forEach((button) => {
		button.addEventListener("click", async (event) => {
			const target = event.currentTarget;
			const action = target.getAttribute("data-task-action");
			const taskId = target.getAttribute("data-task-id");
			if (!taskId) return;

			try {
				if (action === "delete") {
					await apiDelete(`/tasks/${taskId}`, currentToken());
					removeTask(taskId);
					await Promise.all([refreshDashboardSummary(), refreshNotifications()]);
					renderApp();
					return;
				}

				if (action === "status") {
					const nextStatus = target.getAttribute("data-next-status");
					if (!nextStatus) return;
					const updated = await apiPatch(
						`/tasks/${taskId}/status`,
						{ status: nextStatus },
						currentToken(),
					);
					upsertTask(updated);
					const latestTasks = await apiGet("/tasks?limit=500", currentToken());
					setTasks(latestTasks.tasks || []);
					await Promise.all([refreshDashboardSummary(), refreshNotifications()]);
					renderApp();
				}
			} catch (error) {
				setState({ error: error.message || "Task update failed." });
				renderApp();
			}
		});
	});

	document.querySelectorAll("[data-goal-complete]").forEach((button) => {
		button.addEventListener("click", async (event) => {
			const goalId = event.currentTarget.getAttribute("data-goal-complete");
			if (!goalId) return;

			try {
				const goal = await apiPatch(`/focus/goals/${goalId}/complete`, null, currentToken());
				upsertGoal(goal);
				renderApp();
			} catch (error) {
				setState({ error: error.message || "Could not complete goal." });
				renderApp();
			}
		});
	});

	document.querySelectorAll("[data-complete-pomodoro]").forEach((button) => {
		button.addEventListener("click", async (event) => {
			const sessionId = event.currentTarget.getAttribute("data-complete-pomodoro");
			if (!sessionId) return;

			try {
				const active = appState.focus.activePomodoro;
				const cycles = (active?.completed_cycles || 0) + 1;
				await apiPost(
					`/focus/pomodoro/${sessionId}/complete`,
					{ completed_cycles: cycles },
					currentToken(),
				);

				setActivePomodoro(null);
				const history = await apiGet("/focus/pomodoro/history?limit=20", currentToken());
				setPomodoroHistory(history);
				renderApp();
			} catch (error) {
				setState({ error: error.message || "Could not complete pomodoro." });
				renderApp();
			}
		});
	});
}

function openNotificationsModal() {
	const safe = (value) =>
		String(value || "")
			.replaceAll("&", "&amp;")
			.replaceAll("<", "&lt;")
			.replaceAll(">", "&gt;")
			.replaceAll('"', "&quot;")
			.replaceAll("'", "&#39;");

	const formatTimestamp = (value) => {
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) {
			return "Unknown time";
		}
		return date.toLocaleString();
	};

	const items = appState.notifications.items || [];
	const unread = appState.notifications.unread || 0;
	const rows = items
		.map((notification) => {
			const action = notification.is_read
				? `<span class="status-chip">read</span>`
				: `<button class="btn btn-soft btn-xs" type="button" data-mark-notification-read="${notification.id}">Mark Read</button>`;

			return `
				<div class="notification-item ${notification.is_read ? "" : "unread"}">
					<div style="display:flex; justify-content:space-between; gap:.5rem; align-items:center;">
						<strong>${safe(notification.title)}</strong>
						${action}
					</div>
					<p class="muted" style="margin:.3rem 0 0;">${safe(notification.message)}</p>
					<p class="muted" style="margin:.3rem 0 0; font-size:.8rem;">${formatTimestamp(notification.created_at)}</p>
				</div>
			`;
		})
		.join("");

	const body = `
		<div class="stack">
			<div style="display:flex; justify-content:space-between; align-items:center; gap:.6rem;">
				<p class="muted" style="margin:0;">Unread: ${unread}</p>
				<button class="btn btn-soft btn-xs" type="button" id="mark-all-notifications-btn">Mark All Read</button>
			</div>
			<div class="notifications-list">${rows || "<p class='muted'>No notifications yet.</p>"}</div>
		</div>
	`;

	const modal = openModal("Notifications", body);

	const reopen = () => {
		modal.close();
		renderApp();
		openNotificationsModal();
	};

	modal.element.querySelector("#mark-all-notifications-btn")?.addEventListener("click", async () => {
		try {
			await apiPost("/notifications/read-all", null, currentToken());
			markAllNotificationsAsRead();
			reopen();
		} catch (error) {
			setState({ error: error.message || "Could not mark notifications as read." });
			modal.close();
			renderApp();
		}
	});

	modal.element.querySelectorAll("[data-mark-notification-read]").forEach((button) => {
		button.addEventListener("click", async (event) => {
			const notificationId = event.currentTarget.getAttribute("data-mark-notification-read");
			if (!notificationId) {
				return;
			}

			try {
				await apiPatch(`/notifications/${notificationId}/read`, null, currentToken());
				markNotificationAsRead(notificationId);
				reopen();
			} catch (error) {
				setState({ error: error.message || "Could not update notification." });
				modal.close();
				renderApp();
			}
		});
	});
}

function openCreateProjectModal() {
	const modal = openModal(
		"Create Project",
		`
			<form id="create-project-form" class="stack">
				<input class="input-control" name="name" placeholder="Project name" required />
				<textarea class="input-control" name="description" placeholder="Description"></textarea>
				<input class="input-control" name="color" type="color" value="#5D6B4D" />
				<input class="input-control" name="icon" placeholder="Icon (optional)" />
				<button class="btn btn-primary" type="submit">Create</button>
			</form>
		`,
	);

	modal.element.querySelector("#create-project-form")?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const payload = {
			name: String(form.get("name") || "").trim(),
			description: String(form.get("description") || "").trim() || null,
			color: String(form.get("color") || "#5D6B4D"),
			icon: String(form.get("icon") || "").trim() || null,
		};

		try {
			const project = await apiPost("/projects", payload, currentToken());
			setProjects([project, ...appState.projects]);
			setProjectFilter(project.id);
			await refreshDashboardSummary();
			addActivity(`Created project "${project.name}"`, "success");
			modal.close();
			renderApp();
		} catch (error) {
			setState({ error: error.message || "Could not create project." });
			renderApp();
		}
	});
}

function openQuickAddModal() {
	if (!appState.projects.length) {
		setState({ error: "No project found. Create a project first." });
		renderApp();
		return;
	}

	const options = appState.projects
		.map((project) => `<option value="${project.id}">${project.name}</option>`)
		.join("");

	const modal = openModal(
		"Create Task",
		`
			<form id="create-task-form" class="stack">
				<input class="input-control" name="title" placeholder="Task title" required />
				<textarea class="input-control" name="description" placeholder="Task description"></textarea>
				<select class="select-control" name="project_id">${options}</select>
				<select class="select-control" name="priority">
					<option value="low">low</option>
					<option value="medium" selected>medium</option>
					<option value="high">high</option>
					<option value="urgent">urgent</option>
				</select>
				<select class="select-control" name="recurrence_rule">
					<option value="">No recurrence</option>
					<option value="daily">Daily</option>
					<option value="weekly">Weekly</option>
					<option value="monthly">Monthly</option>
				</select>
				<input class="input-control" name="due_date" type="datetime-local" />
				<input class="input-control" name="location" placeholder="Location (optional)" />
				<div class="stack" style="grid-auto-flow:column; gap:.5rem;">
					<label>Urgency<input class="input-control" type="number" min="1" max="10" name="urgency" value="1" /></label>
					<label>Importance<input class="input-control" type="number" min="1" max="10" name="importance" value="1" /></label>
					<label>Difficulty<input class="input-control" type="number" min="1" max="10" name="difficulty" value="1" /></label>
				</div>
				<button class="btn btn-primary" type="submit">Create Task</button>
			</form>
		`,
	);

	modal.element.querySelector("#create-task-form")?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const dueRaw = String(form.get("due_date") || "").trim();
		const recurrenceRule = String(form.get("recurrence_rule") || "").trim();

		const payload = {
			title: String(form.get("title") || "").trim(),
			description: String(form.get("description") || "").trim() || null,
			project_id: String(form.get("project_id") || ""),
			priority: String(form.get("priority") || "medium"),
			recurrence_rule: recurrenceRule || null,
			due_date: dueRaw ? new Date(dueRaw).toISOString() : null,
			location: String(form.get("location") || "").trim() || null,
			urgency: Number(form.get("urgency") || 1),
			importance: Number(form.get("importance") || 1),
			difficulty: Number(form.get("difficulty") || 1),
		};

		try {
			const created = await apiPost("/tasks", payload, currentToken());
			addTask(created);
			await refreshDashboardSummary();
			addActivity(`Created task "${created.title}"`, "success");
			modal.close();
			renderApp();
		} catch (error) {
			setState({ error: error.message || "Could not create task." });
			renderApp();
		}
	});
}

function openCreateGoalModal() {
	const modal = openModal(
		"Create Daily Goal",
		`
			<form id="create-goal-form" class="stack">
				<input class="input-control" name="goal_text" placeholder="Goal text" required />
				<input class="input-control" name="target_date" type="date" required />
				<button class="btn btn-primary" type="submit">Create Goal</button>
			</form>
		`,
	);

	const dateInput = modal.element.querySelector("input[name='target_date']");
	if (dateInput) {
		dateInput.value = new Date().toISOString().slice(0, 10);
	}

	modal.element.querySelector("#create-goal-form")?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const payload = {
			goal_text: String(form.get("goal_text") || "").trim(),
			target_date: String(form.get("target_date") || "").trim(),
		};

		try {
			const goal = await apiPost("/focus/goals", payload, currentToken());
			setGoals([goal, ...appState.focus.goals]);
			modal.close();
			renderApp();
		} catch (error) {
			setState({ error: error.message || "Could not create goal." });
			renderApp();
		}
	});
}

function openStartPomodoroModal() {
	const taskOptions = [
		`<option value="">No linked task</option>`,
		...appState.tasks.slice(0, 200).map((task) => `<option value="${task.id}">${task.title}</option>`),
	].join("");

	const modal = openModal(
		"Start Pomodoro",
		`
			<form id="start-pomodoro-form" class="stack">
				<label>Work Duration (minutes)<input class="input-control" type="number" min="1" max="180" name="duration" value="25" /></label>
				<label>Break Duration (minutes)<input class="input-control" type="number" min="0" max="60" name="break_duration" value="5" /></label>
				<label>Link Task<select class="select-control" name="task_id">${taskOptions}</select></label>
				<button class="btn btn-primary" type="submit">Start Session</button>
			</form>
		`,
	);

	modal.element.querySelector("#start-pomodoro-form")?.addEventListener("submit", async (event) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const taskIdValue = String(form.get("task_id") || "").trim();
		const payload = {
			duration: Number(form.get("duration") || 25),
			break_duration: Number(form.get("break_duration") || 5),
			task_id: taskIdValue || null,
		};

		try {
			const activePomodoro = await apiPost("/focus/pomodoro/start", payload, currentToken());
			setActivePomodoro(activePomodoro);
			const history = await apiGet("/focus/pomodoro/history?limit=20", currentToken());
			setPomodoroHistory(history);
			modal.close();
			renderApp();
		} catch (error) {
			setState({ error: error.message || "Could not start pomodoro." });
			renderApp();
		}
	});
}

function openExportModal() {
	const filteredTasks = getFilteredTasks();
	const totalTasks = appState.tasks.length;
	const filteredCount = filteredTasks.length;

	const modal = openModal(
		"Export Tasks",
		`
			<div class="stack">
				<p class="muted">Choose export format for your tasks:</p>
				<div style="display:flex; gap:1rem; flex-wrap:wrap;">
					<button class="btn btn-soft" id="export-csv-btn" type="button">
						<strong> Export as CSV</strong>
						<p class="muted" style="margin:0.3rem 0 0; font-size:0.85rem;">Best for spreadsheets</p>
					</button>
					<button class="btn btn-soft" id="export-json-btn" type="button">
						<strong> Export as JSON</strong>
						<p class="muted" style="margin:0.3rem 0 0; font-size:0.85rem;">Best for developers</p>
					</button>
				</div>
				<hr style="border:0; border-top:1px solid rgba(31,31,27,.2);" />
				<div style="display:flex; gap:0.5rem;">
					<label style="display:flex; align-items:center; gap:0.5rem;">
						<input type="radio" name="export-scope" value="filtered" checked />
						<span>Export filtered tasks (${filteredCount})</span>
					</label>
					<label style="display:flex; align-items:center; gap:0.5rem;">
						<input type="radio" name="export-scope" value="all" />
						<span>Export all tasks (${totalTasks})</span>
					</label>
				</div>
			</div>
		`,
	);

	modal.element.querySelector("#export-csv-btn")?.addEventListener("click", () => {
		const scope = modal.element.querySelector('input[name="export-scope"]:checked')?.value || "filtered";
		const tasksToExport = scope === "all" ? appState.tasks : filteredTasks;
		exportTasksToCSV(tasksToExport, appState.projects);
		modal.close();
	});

	modal.element.querySelector("#export-json-btn")?.addEventListener("click", () => {
		const scope = modal.element.querySelector('input[name="export-scope"]:checked')?.value || "filtered";
		const tasksToExport = scope === "all" ? appState.tasks : filteredTasks;
		exportTasksToJSON(tasksToExport, appState.projects);
		modal.close();
	});
}

function openActivityFeedModal() {
	const activities = appState.activity || [];

	if (activities.length === 0) {
		openModal("Activity Feed", "<p class='muted'>No activity recorded yet. Start creating tasks and projects to see activity here.</p>");
		return;
	}

	const items = activities
		.map(activity => {
			const icon = activity.type === 'success' ? '' : activity.type === 'error' ? '' : '';
			const time = new Date(activity.timestamp).toLocaleString();
			return `
				<div style="padding:0.75rem 0; border-bottom:1px solid rgba(31,31,27,.1);">
					<div style="display:flex; align-items:start; gap:0.5rem;">
						<span style="font-size:1.2rem;">${icon}</span>
						<div style="flex:1;">
							<div>${activity.description}</div>
							<div class="muted" style="font-size:0.8rem; margin-top:0.2rem;">${time}</div>
						</div>
					</div>
				</div>
			`;
		})
		.join('');

	openModal(
		"Activity Feed",
		`
			<div class="stack">
				<p class="muted">Recent actions and events in your workspace</p>
				<div style="max-height:60vh; overflow-y:auto;">
					${items}
				</div>
			</div>
		`,
	);
}

async function bootstrap() {
	applyTheme(appState.theme);

	loadActivity();

	if (!appState.token) {
		renderAuth();
		startHealthMonitoring();
		return;
	}

	await loadWorkspaceData();
	connectNotificationSocket();
	startHealthMonitoring();
	renderApp();
}

window.addEventListener("beforeunload", () => {
	closeNotificationSocket();
});

function registerKeyboardShortcuts() {
	registerKeyboardShortcut("k", ["ctrl"], () => {
		const searchInput = document.getElementById("task-search");
		if (searchInput) {
			searchInput.focus();
		}
	});

	registerKeyboardShortcut("e", ["ctrl"], () => {
		openExportModal();
	});

	registerKeyboardShortcut("d", ["ctrl"], () => {
		toggleTheme();
		renderApp();
	});

	registerKeyboardShortcut("?", [], () => {
		openKeyboardShortcutsModal();
	});
}

function openKeyboardShortcutsModal() {
	const shortcuts = [
		{ keys: "Ctrl + K", description: "Focus task search" },
		{ keys: "Ctrl + E", description: "Export tasks" },
		{ keys: "Ctrl + D", description: "Toggle dark mode" },
		{ keys: "?", description: "Show keyboard shortcuts" },
		{ keys: "N", description: "New task (when not in input)" },
	];

	const rows = shortcuts
		.map(
			(shortcut) => `
			<div style="display:flex; justify-content:space-between; padding:0.5rem 0; border-bottom:1px solid rgba(31,31,27,.1);">
				<span>${shortcut.description}</span>
				<kbd style="background:rgba(31,31,27,.1); padding:0.2rem 0.5rem; border-radius:4px; font-family:monospace;">${shortcut.keys}</kbd>
			</div>
		`,
		)
		.join("");

	openModal(
		"Keyboard Shortcuts",
		`
			<div class="stack">
				<p class="muted">Use these keyboard shortcuts for faster workflow:</p>
				${rows}
				<p class="muted" style="margin-top:1rem; font-size:0.85rem;">
					 Tip: Shortcuts only work when you're not typing in an input field.
				</p>
			</div>
		`,
	);
}

registerKeyboardShortcuts();

bootstrap();
