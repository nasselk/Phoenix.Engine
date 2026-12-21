/** Resolves once the page has drawn a frame, so what was put on screen shows before heavy work goes on. */
export function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}
//# sourceMappingURL=frames.js.map