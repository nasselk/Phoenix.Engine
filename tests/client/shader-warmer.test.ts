import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";

import { Mesh, PerspectiveCamera, Scene, type WebGLRenderer } from "three";

import { ShaderWarmer } from "../../client/src/rendering/lib/ShaderWarmer";

/** Milliseconds, moved on by the driver alone. */
let clock = 0;
/** What the driver did in each frame: "compile" or "read", one entry per program. */
let frames: string[][] = [];

const page = globalThis as { requestAnimationFrame?: unknown };
const { requestAnimationFrame } = page;
let now: ReturnType<typeof spyOn>;

beforeEach(() => {
	clock = 0;
	frames = [[]];
	now = spyOn(performance, "now").mockImplementation(() => clock);

	page.requestAnimationFrame = (callback: () => void): void => {
		frames.push([]);
		queueMicrotask(callback);
	};
});

afterEach(() => {
	now.mockRestore();
	page.requestAnimationFrame = requestAnimationFrame;
});

/** A warmer over a driver taking `cost` ms at each program's first read, and the scene of `count` meshes it compiles, one program each. */
function warmer(count: number, cost: number, parallel: boolean): { warmer: ShaderWarmer; scene: Scene; programs: object[] } {
	const scene = new Scene();
	const programs: object[] = [];

	const compile = (): void => {
		frames.at(-1)!.push("compile");

		programs.push({
			getUniforms: () => {
				frames.at(-1)!.push("read");
				clock += cost;
			},
			getAttributes: () => {},
		});
	};

	scene.add(...Array.from({ length: count }, () => new Mesh()));

	const three = {
		extensions: { has: () => parallel },
		info: { programs },
		getRenderTarget: () => null,
		setRenderTarget: () => {},
		compile,
		compileAsync: () => Promise.resolve(compile()),
	};

	return { warmer: new ShaderWarmer(three as unknown as WebGLRenderer, scene, () => new PerspectiveCamera()), scene, programs };
}

/** How many programs each frame read, frames reading none left out. */
function reads(): number[] {
	return frames.map((frame) => frame.filter((step) => step === "read").length).filter((count) => count > 0);
}

async function until(condition: () => boolean): Promise<void> {
	while (!condition()) {
		await Bun.sleep(0);
	}
}

describe("ShaderWarmer", () => {
	test("a program freed while the others are read is left alone", async () => {
		const { warmer: shaders, programs } = warmer(6, 20, true);
		const warming = shaders.warmUp();

		await until(() => reads().length === 2);
		programs.pop();
		await warming;

		expect(reads()).toEqual([1, 1, 1, 1, 1]);
	});

	test.each([true, false])("quick programs share a frame until they have held the page for 8 ms (linking in the background: %p)", async (parallel) => {
		await warmer(10, 2, parallel).warmer.warmUp();

		expect(reads()).toEqual([4, 4, 2]);
	});

	test.each([true, false])("slow programs get a frame each (linking in the background: %p)", async (parallel) => {
		await warmer(3, 20, parallel).warmer.warmUp();

		expect(reads()).toEqual([1, 1, 1]);
	});

	test("a driver that cannot link in the background is never asked for a program before the last is read", async () => {
		await warmer(6, 2, false).warmer.warmUp();

		expect(frames.flat()).toEqual(Array.from({ length: 6 }, () => ["compile", "read"]).flat());
	});

	test("what is hidden is compiled after what is shown, a frame each, and nothing is read twice", async () => {
		const { warmer: shaders, scene } = warmer(4, 1, true);

		scene.children.slice(2).forEach((mesh) => (mesh.visible = false));
		await shaders.warmUp({ later: Bun.sleep(5).then(() => frames.push([])) });
		expect(reads()).toEqual([2]);

		await Bun.sleep(30);
		expect(reads()).toEqual([2, 1, 1]);
	});
});
