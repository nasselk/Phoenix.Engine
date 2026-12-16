export function resumeAudio(context) {
    const state = context?.state;
    if (context && state !== "running" && state !== "closed" && state !== "interrupted") {
        context.resume().catch(() => { });
    }
}
//# sourceMappingURL=resume.js.map