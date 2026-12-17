/** Adds a script to the page: true once it has run, false when it failed to load. */
export function loadScript(src: string): Promise<boolean> {
	return new Promise((resolve) => {
		const script = document.createElement("script");

		script.src = src;
		script.async = true;
		script.addEventListener("load", () => resolve(true), { once: true });
		script.addEventListener("error", () => resolve(false), { once: true });

		document.head.appendChild(script);
	});
}
