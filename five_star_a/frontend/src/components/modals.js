export function openModal(title, bodyHtml) {
	const host = document.createElement("div");
	host.innerHTML = `
		<div data-modal-overlay style="position: fixed; inset: 0; background: rgba(31,31,27,0.5); display: grid; place-items: center; z-index: 40; padding: 1rem;">
			<section style="width: min(560px, 94vw); max-height: 88vh; overflow: auto; background: #fff; border-radius: 16px; padding: 1rem; box-shadow: 0 14px 36px rgba(0,0,0,0.23);">
				<div style="display:flex; justify-content:space-between; align-items:center; gap:.6rem; margin-bottom:.8rem;">
					<h3 style="margin: 0;">${title}</h3>
					<button data-close-modal type="button" class="btn btn-soft">Close</button>
				</div>
				<div>${bodyHtml}</div>
			</section>
		</div>
	`;

	const close = () => host.remove();
	host.querySelectorAll("[data-close-modal]").forEach((button) => {
		button.addEventListener("click", close);
	});

	host.querySelector("[data-modal-overlay]")?.addEventListener("click", (event) => {
		if (event.target === event.currentTarget) {
			close();
		}
	});

	document.body.appendChild(host);
	return {
		element: host,
		close,
	};
}
