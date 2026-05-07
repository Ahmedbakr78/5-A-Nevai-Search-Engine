import { apiPost } from "./api.js";

export async function login(username, password) {
	return apiPost("/auth/login", { username, password });
}

export async function register(payload) {
	return apiPost("/auth/register", payload);
}

export function storeToken(token) {
	localStorage.setItem("five-star-a-token", token);
}

export function getToken() {
	return localStorage.getItem("five-star-a-token");
}

export function clearToken() {
	localStorage.removeItem("five-star-a-token");
}
