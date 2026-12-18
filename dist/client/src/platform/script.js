/** Adds a script to the page, with these attributes: true once it has run, false when it failed to load. */
export function loadScript(src, attributes = {}) {
    return new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        for (const [name, value] of Object.entries(attributes))
            script.setAttribute(name, value);
        script.addEventListener("load", () => resolve(true), { once: true });
        script.addEventListener("error", () => resolve(false), { once: true });
        document.head.appendChild(script);
    });
}
//# sourceMappingURL=script.js.map