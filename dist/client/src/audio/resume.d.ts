/**
 * Resumes a stopped audio context. Left alone while it runs, is closed, or is "interrupted": iOS holds it there through
 * a call, Siri, an alarm or another app's sound, refuses to resume it until that ends, and the next gesture tries again.
 * A refusal is expected, never an error.
 */
export declare function resumeAudio(context: AudioContext | null | undefined): void;
//# sourceMappingURL=resume.d.ts.map