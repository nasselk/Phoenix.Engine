/**
 * Resumes a stopped audio context. Left alone while it runs, is closed, or is "interrupted": iOS holds it there through
 * a call, Siri, an alarm or another app's sound, refuses to resume it until that ends, and the next gesture tries again.
 * A refusal is expected, never an error.
 */
export declare function resumeAudio(context: AudioContext | null | undefined): void;
/**
 * Howler resumes its context on every sound played, an interrupted one included, and leaves a refusal uncaught. This
 * keeps its tries, one of which brings the sound back, and drops the refusals: a refused resume never settles, so
 * Howler does not take the context for running. Done at each try, since Howler may replace its context.
 */
export declare function quietHowler(howler: object): void;
//# sourceMappingURL=resume.d.ts.map