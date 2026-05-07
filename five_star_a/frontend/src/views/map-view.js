export function renderMapView(state) {
	const locationTasks = state.visibleTasks.filter((task) => task.location);
	const list = locationTasks
		.map((task) => `<li><strong>${task.title}</strong><br /><span class="muted">${task.location}</span></li>`)
		.join("");

	return `
		<section class="view-frame stack">
			<h2 style="font-family: var(--font-display); margin: 0;">Map View</h2>
			<div class="map-canvas">${locationTasks.length ? `${locationTasks.length} task(s) with locations` : "No location data yet"}</div>
			${
				locationTasks.length
					? `<ul class="stack" style="margin:0; padding-left: 1rem;">${list}</ul>`
					: "<p class='muted'>Add location when creating/updating tasks to see them here.</p>"
			}
		</section>
	`;
}
