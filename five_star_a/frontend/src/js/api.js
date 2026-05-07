const FALLBACK_BASE_URL = "http://localhost:8000";

function getBaseUrl() {
	return localStorage.getItem("five-star-a-api") || FALLBACK_BASE_URL;
}

export function getApiBaseUrl() {
	return getBaseUrl();
}

function buildHeaders(token, bodyProvided) {
	const headers = {};
	if (bodyProvided) {
		headers["Content-Type"] = "application/json";
	}
	if (token) {
		headers.Authorization = `Bearer ${token}`;
	}
	return headers;
}

async function parseError(response, method, path) {
	let detail = `${method} ${path} failed`;
	try {
		const payload = await response.json();
		if (typeof payload?.detail === "string") {
			detail = payload.detail;
		}

		if (Array.isArray(payload?.errors) && payload.errors.length) {
			const validationMessages = payload.errors
				.map((err) => {
					const loc = Array.isArray(err?.loc)
						? err.loc.filter((part) => part !== "body").join(".")
						: "";
					const msg = typeof err?.msg === "string" ? err.msg : "Invalid value";
					return loc ? `${loc}: ${msg}` : msg;
				})
				.filter(Boolean);

			if (validationMessages.length) {
				detail = validationMessages.join("; ");
			}
		}
	} catch {
		// Ignore JSON parsing failures and keep generic message.
	}

	const error = new Error(detail);
	error.status = response.status;
	error.path = path;
	throw error;
}

async function apiRequest(path, { method = "GET", body = null, token = null } = {}) {
	let response;
	try {
		response = await fetch(`${getBaseUrl()}${path}`, {
			method,
			headers: buildHeaders(token, body !== null),
			body: body !== null ? JSON.stringify(body) : undefined,
		});
	} catch (networkError) {
		const error = new Error(`Network error: Cannot reach server at ${getBaseUrl()}`);
		error.status = 0;
		error.path = path;
		error.networkError = true;
		throw error;
	}

	if (!response.ok) {
		await parseError(response, method, path);
	}

	if (response.status === 204) {
		return null;
	}

	return response.json();
}

export async function apiGet(path, token) {
	return apiRequest(path, { method: "GET", token });
}

export async function apiPost(path, body, token) {
	return apiRequest(path, { method: "POST", body, token });
}

export async function apiPut(path, body, token) {
	return apiRequest(path, { method: "PUT", body, token });
}

export async function apiPatch(path, body, token) {
	return apiRequest(path, { method: "PATCH", body, token });
}

export async function apiDelete(path, token) {
	return apiRequest(path, { method: "DELETE", token });
}

export async function checkHealth() {
	const startTime = performance.now();
	try {
		const response = await fetch(`${getBaseUrl()}/health`, {
			method: "GET",
		});
		const latency = Math.round(performance.now() - startTime);
		
		if (response.ok) {
			const data = await response.json();
			return {
				online: true,
				latency,
				data,
			};
		}
		
		return {
			online: false,
			latency,
			data: null,
		};
	} catch (error) {
		const latency = Math.round(performance.now() - startTime);
		return {
			online: false,
			latency,
			error: error.message,
		};
	}
}
