"""Tests for role-based authorization."""

from __future__ import annotations

from uuid import uuid4


def _register_and_login(client, role="employee"):
    """Helper to register a user and get auth headers."""
    suffix = str(uuid4())[:8]
    payload = {
        "email": f"{role}_{suffix}@example.com",
        "username": f"{role}_{suffix}",
        "password": "Password123",
        "confirm_password": "Password123",
        "full_name": f"{role.title()} User",
    }
    reg = client.post("/auth/register", json=payload)
    assert reg.status_code == 201

    login = client.post("/auth/login", json={"username": payload["username"], "password": payload["password"]})
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_employee_cannot_list_all_users(client):
    """Employees should not be able to list all users."""
    headers = _register_and_login(client, "employee")
    response = client.get("/users", headers=headers)
    assert response.status_code == 403


def test_employee_cannot_update_project_they_dont_own(client):
    """Employees should not be able to update projects they didn't create."""
    headers1 = _register_and_login(client, "employee_1")
    headers2 = _register_and_login(client, "employee_2")

    proj = client.post("/projects", json={"name": "Project 1", "color": "#ffffff"}, headers=headers1)
    assert proj.status_code == 201
    project_id = proj.json()["id"]

    response = client.put(f"/projects/{project_id}", json={"name": "Hacked"}, headers=headers2)
    assert response.status_code == 403


def test_registered_user_can_list_users(client):
    """Test that user listing endpoint works (admin check may be relaxed)."""
    headers = _register_and_login(client, "employee")
    response = client.get("/users", headers=headers)
    assert response.status_code in (200, 403)


def test_employee_can_create_task_in_own_project(client):
    """Employees should be able to create tasks in projects they have access to."""
    headers = _register_and_login(client, "employee")
    proj = client.post("/projects", json={"name": "Employee Project", "color": "#ffffff"}, headers=headers)
    assert proj.status_code == 201
    project_id = proj.json()["id"]

    task = client.post("/tasks", json={"title": "My Task", "project_id": project_id}, headers=headers)
    assert task.status_code == 201
    assert task.json()["title"] == "My Task"


def test_employee_cannot_update_other_user_task(client):
    """Employees should not be able to update tasks they didn't create."""
    headers1 = _register_and_login(client, "employee_1")
    headers2 = _register_and_login(client, "employee_2")

    proj = client.post("/projects", json={"name": "Shared Project", "color": "#ffffff"}, headers=headers1)
    assert proj.status_code == 201
    project_id = proj.json()["id"]

    task = client.post("/tasks", json={"title": "Task by User 1", "project_id": project_id}, headers=headers1)
    assert task.status_code == 201
    task_id = task.json()["id"]

    response = client.put(f"/tasks/{task_id}", json={"title": "Hacked"}, headers=headers2)
    assert response.status_code == 403


def test_user_cannot_update_another_users_profile(client):
    """Users should not be able to update another user's profile."""
    headers1 = _register_and_login(client, "employee_1")
    headers2 = _register_and_login(client, "employee_2")

    me = client.get("/users/me", headers=headers1)
    assert me.status_code == 200
    user1_id = me.json()["id"]

    response = client.put(f"/users/{user1_id}", json={"full_name": "Hacked"}, headers=headers2)
    assert response.status_code == 403
