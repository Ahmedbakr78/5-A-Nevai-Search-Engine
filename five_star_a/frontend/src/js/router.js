const routes = new Map();

export function registerRoute(path, renderFn) {
	routes.set(path, renderFn);
}

export function resolveRoute() {
	const hash = window.location.hash.replace("#", "") || "/home";
	return routes.get(hash) || routes.get("/404");
}

export function startRouter(renderContext) {
	const run = () => {
		const renderer = resolveRoute();
		if (renderer) {
			renderer(renderContext);
		}
	};

	window.addEventListener("hashchange", run);
	run();
}
