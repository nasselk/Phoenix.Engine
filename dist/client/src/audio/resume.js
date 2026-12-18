/**
 * Resumes a stopped audio context. Left alone while it runs, is closed, or is "interrupted": iOS holds it there through
 * a call, Siri, an alarm or another app's sound, refuses to resume it until that ends, and the next gesture tries again.
 * A refusal is expected, never an error.
 */
export function resumeAudio(context) {
    const state = context?.state;
    if (context && state !== "running" && state !== "closed" && state !== "interrupted") {
        context.resume().catch(() => { });
    }
}
//# sourceMappingURL=resume.js.map