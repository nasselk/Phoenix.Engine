/**
 * Resumes a stopped audio context. Left alone while it runs, is closed, or is "interrupted": iOS holds it there through
 * a call, Siri, an alarm or another app's sound, refuses to resume it until that ends, and the next gesture tries again.
 * A refusal is expected, never an error.
 */
export function resumeAudio(context: AudioContext | null | undefined): void {
	const state: string | undefined = context?.state;

	if (context && state !== "running" && state !== "closed" && state !== "interrupted") {
		context.resume().catch(() => {});
	}
}

interface AutoResumer {
	ctx: AudioContext | null;
	_autoResume(): unknown;
}

const quieted = new WeakSet<AudioContext>();

/**
 * Howler resumes its context on every sound played, an interrupted one included, and leaves a refusal uncaught. This
 * keeps its tries, one of which brings the sound back, and drops the refusals: a refused resume never settles, so
 * Howler does not take the context for running. Done at each try, since Howler may replace its context.
 */
export function quietHowler(howler: object): void {
	const resumer = howler as AutoResumer;
	const autoResume = resumer._autoResume;

	resumer._autoResume = () => {
		const context = resumer.ctx;

		if (context && !quieted.has(context)) {
			const resume = context.resume.bind(context);

			context.resume = () => resume().catch(() => new Promise<void>(() => {}));
			quieted.add(context);
		}

		return autoResume.call(resumer);
	};
}
