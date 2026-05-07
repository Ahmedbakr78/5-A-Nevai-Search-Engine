from __future__ import annotations


def parse_email_to_task(subject: str, body: str) -> dict:
	title = subject.strip() or "Task from email"
	description = body.strip()
	return {
		"title": title,
		"description": description,
		"priority": "medium",
	}
