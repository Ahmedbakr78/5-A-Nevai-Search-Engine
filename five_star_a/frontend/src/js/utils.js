/**
 * Escape HTML to prevent XSS
 */
export function escapeHtml(text) {
	if (!text) return "";
	const div = document.createElement("div");
	div.textContent = text;
	return div.innerHTML;
}

/**
 * Format date string
 */
export function formatDate(dateString) {
	if (!dateString) return "";
	const date = new Date(dateString);
	if (isNaN(date.getTime())) return "";
	return date.toLocaleDateString();
}

/**
 * Format date and time
 */
export function formatDateTime(dateString) {
	if (!dateString) return "";
	const date = new Date(dateString);
	if (isNaN(date.getTime())) return "";
	return date.toLocaleString();
}

/**
 * Export tasks to CSV format
 */
export function exportTasksToCSV(tasks, projects = []) {
	if (!tasks || tasks.length === 0) {
		return;
	}

	const headers = [
		"ID",
		"Title",
		"Description",
		"Status",
		"Priority",
		"Project",
		"Due Date",
		"Location",
		"Urgency",
		"Importance",
		"Difficulty",
		"Created At",
	];

	const projectMap = new Map(projects.map((p) => [p.id, p.name]));

	const rows = tasks.map((task) => [
		task.id,
		`"${(task.title || "").replace(/"/g, '""')}"`,
		`"${(task.description || "").replace(/"/g, '""')}"`,
		task.status,
		task.priority,
		projectMap.get(task.project_id) || "Unassigned",
		task.due_date || "",
		`"${(task.location || "").replace(/"/g, '""')}"`,
		task.urgency || "",
		task.importance || "",
		task.difficulty || "",
		task.created_at || "",
	]);

	const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
	downloadFile(csvContent, `tasks-export-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
}

/**
 * Export tasks to JSON format
 */
export function exportTasksToJSON(tasks, projects = []) {
	if (!tasks || tasks.length === 0) {
		return;
	}

	const projectMap = new Map(projects.map((p) => [p.id, p.name]));

	const exportData = tasks.map((task) => ({
		id: task.id,
		title: task.title,
		description: task.description,
		status: task.status,
		priority: task.priority,
		project: projectMap.get(task.project_id) || "Unassigned",
		due_date: task.due_date,
		location: task.location,
		urgency: task.urgency,
		importance: task.importance,
		difficulty: task.difficulty,
		created_at: task.created_at,
	}));

	const jsonContent = JSON.stringify(exportData, null, 2);
	downloadFile(jsonContent, `tasks-export-${new Date().toISOString().slice(0, 10)}.json`, "application/json");
}

/**
 * Helper to trigger file download
 */
function downloadFile(content, filename, mimeType) {
	const blob = new Blob([content], { type: mimeType });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	URL.revokeObjectURL(url);
}

/**
 * Format relative time
 */
export function formatRelativeTime(dateString) {
	if (!dateString) return "Unknown";

	const date = new Date(dateString);
	const now = new Date();
	const diffMs = now - date;
	const diffSec = Math.floor(diffMs / 1000);
	const diffMin = Math.floor(diffSec / 60);
	const diffHour = Math.floor(diffMin / 60);
	const diffDay = Math.floor(diffHour / 24);

	if (diffSec < 60) return "Just now";
	if (diffMin < 60) return `${diffMin}m ago`;
	if (diffHour < 24) return `${diffHour}h ago`;
	if (diffDay < 7) return `${diffDay}d ago`;

	return date.toLocaleDateString();
}

/**
 * Keyboard shortcut handler registry
 */
export const keyboardShortcuts = new Map();

export function registerKeyboardShortcut(key, modifiers, handler) {
	const shortcutKey = `${modifiers.sort().join("+")}+${key.toLowerCase()}`;
	keyboardShortcuts.set(shortcutKey, handler);
}

export function initKeyboardShortcuts() {
	document.addEventListener("keydown", (event) => {
		// Ignore if user is typing in input fields
		if (
			event.target.tagName === "INPUT" ||
			event.target.tagName === "TEXTAREA" ||
			event.target.isContentEditable
		) {
			return;
		}

		const modifiers = [];
		if (event.ctrlKey || event.metaKey) modifiers.push("ctrl");
		if (event.shiftKey) modifiers.push("shift");
		if (event.altKey) modifiers.push("alt");

		const key = event.key.toLowerCase();
		const shortcutKey = `${modifiers.sort().join("+")}+${key}`;

		const handler = keyboardShortcuts.get(shortcutKey);
		if (handler) {
			event.preventDefault();
			handler(event);
		}
	});
}
