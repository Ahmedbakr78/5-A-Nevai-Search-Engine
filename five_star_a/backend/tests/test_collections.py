from __future__ import annotations


def test_create_collection(client, auth_headers):
	response = client.post(
		"/collections",
		json={"name": "My Collection", "description": "group", "color": "#444444", "default_view": "list"},
		headers=auth_headers,
	)
	assert response.status_code == 201
	assert response.json()["name"] == "My Collection"
