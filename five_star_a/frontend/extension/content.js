document.addEventListener("keydown", (event) => {
	if (!event.altKey || event.key.toLowerCase() !== "a") {
		return;
	}

	const selectedText = window.getSelection()?.toString().trim();
	if (!selectedText) {
		return;
	}

	chrome.storage.sync.get(["apiBase", "token", "projectId"], (settings) => {
		chrome.runtime.sendMessage({
			type: "CREATE_TASK",
			payload: {
				title: selectedText.slice(0, 70),
				description: selectedText,
				apiBase: settings.apiBase || "http://localhost:8000",
				token: settings.token || "",
				projectId: settings.projectId || "",
			},
		});
	});
});
