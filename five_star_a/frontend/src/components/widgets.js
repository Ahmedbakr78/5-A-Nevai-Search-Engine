import { escapeHtml, formatDate } from "../js/utils.js";

function renderWeather(weather) {
	if (!weather?.current) {
		return `<div class="widget"><strong>Weather</strong><p class="muted">Grant location permission to load live weather.</p></div>`;
	}

	const current = weather.current;
	return `
		<div class="widget">
			<strong>Weather</strong>
			<p class="muted">${current.temperature ?? "-"}°C • feels ${current.apparent_temperature ?? "-"}°C</p>
			<p class="muted">Humidity ${current.humidity ?? "-"}% • Wind ${current.wind_speed ?? "-"} km/h</p>
		</div>
	`;
}

function renderGoals(goals) {
	if (!goals.length) {
		return `<div class="widget"><strong>Daily Goals</strong><p class="muted">No goals yet. Use "New Goal".</p></div>`;
	}

	const items = goals
		.slice(0, 4)
		.map((goal) => {
			const action = goal.is_completed
				? `<span class="status-chip">done</span>`
				: `<button class="btn btn-soft btn-xs" type="button" data-goal-complete="${goal.id}">Complete</button>`;
			return `
				<div style="display:flex; align-items:center; justify-content:space-between; gap:.4rem; margin-top:.4rem;">
					<div>
						<div>${escapeHtml(goal.goal_text)}</div>
						<div class="muted">${formatDate(goal.target_date)}</div>
					</div>
					${action}
				</div>
			`;
		})
		.join("");

	return `<div class="widget"><strong>Daily Goals</strong>${items}</div>`;
}

function renderPomodoro(activePomodoro, history) {
	if (!activePomodoro) {
		return `<div class="widget"><strong>Pomodoro</strong><p class="muted">No active session. Start one from the top bar.</p></div>`;
	}

	const historyCount = history?.length || 0;
	return `
		<div class="widget">
			<strong>Pomodoro</strong>
			<p class="muted">Active: ${activePomodoro.duration}m work / ${activePomodoro.break_duration}m break</p>
			<p class="muted">Completed cycles: ${activePomodoro.completed_cycles || 0}</p>
			<p class="muted">History entries: ${historyCount}</p>
			<button class="btn btn-soft btn-xs" type="button" data-complete-pomodoro="${activePomodoro.id}">Complete Session</button>
		</div>
	`;
}

export function renderWidgets(state) {
	const summary = state.dashboard;
	const tasks = summary?.tasks || {};
	const completionRate = Math.round((tasks.completion_rate || 0) * 100);
	const goals = state.focus?.goals || [];
	const weather = state.focus?.weather || null;
	const activePomodoro = state.focus?.activePomodoro || null;
	const pomodoroHistory = state.focus?.pomodoroHistory || [];
	const unreadNotifications = state.notifications?.unread || 0;
	const totalNotifications = state.notifications?.total || 0;

	return `
		<section class="widget-grid">
			<div class="widget"><strong>Projects</strong><p class="muted">${summary?.projects || 0}</p></div>
			<div class="widget"><strong>Total Tasks</strong><p class="muted">${tasks.total || 0}</p></div>
			<div class="widget"><strong>Completed</strong><p class="muted">${tasks.done || 0} (${completionRate}%)</p></div>
			<div class="widget"><strong>Overdue</strong><p class="muted">${tasks.overdue || 0}</p></div>
			<div class="widget"><strong>Notifications</strong><p class="muted">${unreadNotifications} unread of ${totalNotifications}</p></div>
			${renderWeather(weather)}
			${renderGoals(goals)}
			${renderPomodoro(activePomodoro, pomodoroHistory)}
		</section>
	`;
}
