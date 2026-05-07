chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	if (message.type !== "CREATE_TASK") {
		return false;
	}

	const payload = message.payload || {};
	const apiBase = payload.apiBase || "http://localhost:8000";
	const token = payload.token;
	const projectId = payload.projectId;

	if (!token || !projectId || !payload.title) {
		sendResponse({ ok: false, error: "Missing token, project, or title." });
		return false;
	}

	const body = {
		title: payload.title,
		description: payload.description || null,
		priority: "medium",
		project_id: projectId,
	};

	fetch(`${apiBase}/tasks`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${token}`,
		},
		body: JSON.stringify(body),
	})
		.then(async (response) => {
			if (!response.ok) {
				let detail = "Task creation failed";
				try {
					const errPayload = await response.json();
					if (typeof errPayload?.detail === "string") {
						detail = errPayload.detail;
					}
				} catch {
					// Keep default error detail.
				}
				sendResponse({ ok: false, error: detail });
				return;
			}

			sendResponse({ ok: true });
		})
		.catch(() => {
			sendResponse({ ok: false, error: "Network error while creating task." });
		});

	return true;
});
