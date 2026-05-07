import { getToken } from "./auth.js";

function newFocusState() {
	return {
		weather: null,
		goals: [],
		activePomodoro: null,
		pomodoroHistory: [],
	};
}

function newNotificationState() {
	return {
		items: [],
		total: 0,
		unread: 0,
		connected: false,
	};
}

export const appState = {
	token: getToken(),
	user: null,
	projects: [],
	tasks: [],
	dashboard: null,
	focus: newFocusState(),
	notifications: newNotificationState(),
	activeView: "list",
	activeProjectId: "all",
	filters: {
		status: "all",
		priority: "all",
		search: "",
	},
	loading: false,
	error: "",
	server: {
		online: false,
		latency: 0,
		lastChecked: null,
		checking: false,
	},
	theme: localStorage.getItem("five-star-a-theme") || "light",
	activity: [],
};

export function setState(patch) {
	Object.assign(appState, patch);
}

export function setActiveView(view) {
	appState.activeView = view;
}

export function setToken(token) {
	appState.token = token;
}

export function setUser(user) {
	appState.user = user;
}

export function setProjects(projects) {
	appState.projects = projects;
	if (appState.activeProjectId !== "all") {
		const exists = projects.some((project) => project.id === appState.activeProjectId);
		if (!exists) {
			appState.activeProjectId = "all";
		}
	}
}

export function setTasks(tasks) {
	appState.tasks = tasks;
}

export function setDashboard(dashboard) {
	appState.dashboard = dashboard;
}

export function resetFocusData() {
	appState.focus = newFocusState();
}

export function resetNotificationsData() {
	appState.notifications = newNotificationState();
}

export function setFocusData({ weather = null, goals = [], activePomodoro = null, pomodoroHistory = [] } = {}) {
	appState.focus = {
		weather,
		goals,
		activePomodoro,
		pomodoroHistory,
	};
}

export function setWeather(weather) {
	appState.focus = { ...appState.focus, weather };
}

export function setGoals(goals) {
	appState.focus = { ...appState.focus, goals };
}

export function upsertGoal(goal) {
	const index = appState.focus.goals.findIndex((item) => item.id === goal.id);
	if (index === -1) {
		appState.focus = { ...appState.focus, goals: [goal, ...appState.focus.goals] };
		return;
	}

	const goals = [...appState.focus.goals];
	goals[index] = goal;
	appState.focus = { ...appState.focus, goals };
}

export function setActivePomodoro(activePomodoro) {
	appState.focus = { ...appState.focus, activePomodoro };
}

export function setPomodoroHistory(pomodoroHistory) {
	appState.focus = { ...appState.focus, pomodoroHistory };
}

export function setNotificationsData({ items = [], total = 0, unread = 0, connected = false } = {}) {
	appState.notifications = {
		items,
		total,
		unread,
		connected,
	};
}

export function setNotificationConnection(connected) {
	appState.notifications = { ...appState.notifications, connected };
}

export function addNotification(notification) {
	const exists = appState.notifications.items.some((item) => item.id === notification.id);
	if (exists) {
		return;
	}

	const nextItems = [notification, ...appState.notifications.items].slice(0, 100);
	const unreadDelta = notification.is_read ? 0 : 1;
	appState.notifications = {
		...appState.notifications,
		items: nextItems,
		total: appState.notifications.total + 1,
		unread: appState.notifications.unread + unreadDelta,
	};
}

export function markNotificationAsRead(notificationId) {
	let changed = false;
	const nextItems = appState.notifications.items.map((notification) => {
		if (notification.id !== notificationId || notification.is_read) {
			return notification;
		}

		changed = true;
		return {
			...notification,
			is_read: true,
			read_at: new Date().toISOString(),
		};
	});

	if (!changed) {
		return;
	}

	appState.notifications = {
		...appState.notifications,
		items: nextItems,
		unread: Math.max(0, appState.notifications.unread - 1),
	};
}

export function markAllNotificationsAsRead() {
	const nextItems = appState.notifications.items.map((notification) => ({
		...notification,
		is_read: true,
		read_at: notification.read_at || new Date().toISOString(),
	}));

	appState.notifications = {
		...appState.notifications,
		items: nextItems,
		unread: 0,
	};
}

export function addTask(task) {
	appState.tasks = [task, ...appState.tasks];
}

export function upsertTask(task) {
	const index = appState.tasks.findIndex((item) => item.id === task.id);
	if (index === -1) {
		appState.tasks = [task, ...appState.tasks];
		return;
	}

	const next = [...appState.tasks];
	next[index] = task;
	appState.tasks = next;
}

export function removeTask(taskId) {
	appState.tasks = appState.tasks.filter((task) => task.id !== taskId);
}

export function setProjectFilter(projectId) {
	appState.activeProjectId = projectId;
}

export function setFilters(patch) {
	appState.filters = { ...appState.filters, ...patch };
}

export function getProjectName(projectId) {
	const project = appState.projects.find((item) => item.id === projectId);
	return project?.name || "Unassigned";
}

export function getFilteredTasks() {
	let result = [...appState.tasks];

	if (appState.activeProjectId !== "all") {
		result = result.filter((task) => task.project_id === appState.activeProjectId);
	}

	if (appState.filters.status !== "all") {
		result = result.filter((task) => task.status === appState.filters.status);
	}

	if (appState.filters.priority !== "all") {
		result = result.filter((task) => task.priority === appState.filters.priority);
	}

	if (appState.filters.search.trim()) {
		const keyword = appState.filters.search.trim().toLowerCase();
		result = result.filter(
			(task) =>
				task.title.toLowerCase().includes(keyword) ||
				(task.description || "").toLowerCase().includes(keyword),
		);
	}

	return result;
}

export function setServerStatus(patch) {
	appState.server = { ...appState.server, ...patch };
}

export function setTheme(theme) {
	appState.theme = theme;
	localStorage.setItem("five-star-a-theme", theme);
	applyTheme(theme);
}

export function toggleTheme() {
	const newTheme = appState.theme === "light" ? "dark" : "light";
	setTheme(newTheme);
}

export function applyTheme(theme) {
	const root = document.documentElement;
	if (theme === "dark") {
		root.setAttribute("data-theme", "dark");
	} else {
		root.removeAttribute("data-theme");
	}
}

export function addActivity(description, type = "info") {
	const activity = {
		id: Date.now().toString(),
		description,
		type,
		timestamp: new Date().toISOString(),
	};
	
	const newActivity = [activity, ...appState.activity].slice(0, 50);
	appState.activity = newActivity;
	
	// Save to localStorage
	try {
		localStorage.setItem("five-star-a-activity", JSON.stringify(newActivity.slice(0, 20)));
	} catch (error) {
		// Ignore storage errors
	}
}

export function loadActivity() {
	try {
		const stored = localStorage.getItem("five-star-a-activity");
		if (stored) {
			appState.activity = JSON.parse(stored);
		}
	} catch (error) {
		appState.activity = [];
	}
}
