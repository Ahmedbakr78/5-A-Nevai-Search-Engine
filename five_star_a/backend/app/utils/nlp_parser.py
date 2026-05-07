from __future__ import annotations

from datetime import datetime

import dateparser
from dateparser.search import search_dates


PRIORITY_KEYWORDS = {
    "urgent": "urgent",
    "asap": "urgent",
    "high": "high",
    "important": "high",
    "medium": "medium",
    "normal": "medium",
    "low": "low",
}


def parse_natural_language_task(text: str) -> dict:
    lowered = text.lower()
    priority = "medium"
    for keyword, mapped in PRIORITY_KEYWORDS.items():
        if keyword in lowered:
            priority = mapped
            break

    due_date = None
    matches = search_dates(text, settings={"PREFER_DATES_FROM": "future"})
    if matches:
        due_date = matches[0][1]

    if due_date is None:
        # Fallback parser for explicit date-like strings in short commands.
        due_date = dateparser.parse(text)

    return {
        "title": text.strip().capitalize(),
        "description": text.strip(),
        "priority": priority,
        "due_date": due_date if isinstance(due_date, datetime) else None,
    }
