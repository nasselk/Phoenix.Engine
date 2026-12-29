import { describe, expect, test } from "bun:test";

import { Howler } from "howler";

import { encodeWav, type PCMSource } from "../../client/src/audio/lib/SoundBuilder";
import { quietHowler, resumeAudio } from "../../client/src/audio/resume";

function context(state: string, resume: () => Promise<void> = () => Promise.resolve()): AudioContext & { resumes: number } {
	const fake = {
		state,
		resumes: 0,
		resume: () => {
			fake.resumes++;
			return resume();
		},
	};

	return fake as unknown as AudioContext & { resumes: number };
}

describe("resumeAudio", () => {
	test("resumes a suspended context and leaves running, closed and interrupted ones alone", () => {
		const states = ["suspended", "running", "closed", "interrupted"].map((state) => context(state));

		for (const audio of states) {
			resumeAudio(audio);
		}

		expect(states.map((audio) => audio.resumes)).toEqual([1, 0, 0, 0]);
		expect(() => resumeAudio(null)).not.toThrow();
	});

	test("a refused resume is never an unhandled rejection", async () => {
		const unhandled: unknown[] = [];
		const listen = (reason: unknown) => unhandled.push(reason);

		process.on("unhandledRejection", listen);

		try {
			resumeAudio(context("suspended", () => Promise.reject(new DOMException("refused", "InvalidStateError"))));

			await new Promise((resolve) => setTimeout(resolve, 10));
		} finally {
			process.off("unhandledRejection", listen);
		}

		expect(unhandled).toEqual([]);
	});
});

describe("quietHowler", () => {
	test("Howler's refused resumes are never unhandled, and it runs again once one is accepted", async () => {
		const howler = Howler as unknown as { ctx: AudioContext | null; state: string; _autoResume(): void };
		const { ctx, state, _autoResume } = howler;
		const unhandled: unknown[] = [];
		const listen = (reason: unknown) => unhandled.push(reason);
		let interrupted = true;
		const audio = context("interrupted", () => (interrupted ? Promise.reject(new DOMException("refused", "InvalidStateError")) : Promise.resolve()));

		process.on("unhandledRejection", listen);

		try {
			quietHowler(Howler);
			howler.ctx = audio;
			howler.state = "suspended";
			howler._autoResume();
			howler._autoResume();
			await new Promise((resolve) => setTimeout(resolve, 10));

			expect(audio.resumes).toBe(2);
			expect(howler.state).toBe("suspended");

			interrupted = false;
			howler._autoResume();
			await new Promise((resolve) => setTimeout(resolve, 10));

			expect(howler.state).toBe("running");
		} finally {
			process.off("unhandledRejection", listen);
			howler.ctx = ctx;
			howler.state = state;
			howler._autoResume = _autoResume;
		}

		expect(unhandled).toEqual([]);
	});
});

function source(sampleRate: number, ...channels: number[][]): PCMSource {
	return {
		sampleRate,
		numberOfChannels: channels.length,
		length: channels[0]!.length,
		getChannelData: (channel) => Float32Array.from(channels[channel]!),
	};
}

function ascii(view: DataView, offset: number, length: number): string {
	return String.fromCharCode(...new Uint8Array(view.buffer, offset, length));
}

describe("encodeWav", () => {
	test("writes a 16-bit PCM header describing the samples", () => {
		const view = new DataView(encodeWav(source(22050, [0, 0, 0], [0, 0, 0])));

		expect(ascii(view, 0, 4)).toBe("RIFF");
		expect(view.getUint32(4, true)).toBe(36 + 12);
		expect(ascii(view, 8, 8)).toBe("WAVEfmt ");
		expect(view.getUint16(20, true)).toBe(1);
		expect(view.getUint16(22, true)).toBe(2);
		expect(view.getUint32(24, true)).toBe(22050);
		expect(view.getUint32(28, true)).toBe(22050 * 4);
		expect(view.getUint16(32, true)).toBe(4);
		expect(view.getUint16(34, true)).toBe(16);
		expect(ascii(view, 36, 4)).toBe("data");
		expect(view.getUint32(40, true)).toBe(12);
		expect(view.byteLength).toBe(44 + 12);
	});

	test("interleaves channels and clamps samples to the 16-bit range", () => {
		const view = new DataView(encodeWav(source(44100, [1, -1, 2], [0.5, -2, 0])));
		const samples = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true));

		expect(samples).toEqual([32767, 16383, -32768, -32768, 32767, 0]);
	});
});
