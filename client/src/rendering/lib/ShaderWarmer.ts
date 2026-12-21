import type { Camera, Mesh, Object3D, Scene, WebGLProgram, WebGLRenderer, WebGLRenderTarget } from "three";

import { nextFrame } from "../../utils/frames";

export type WarmUpOptions = {
	/** What to compile; the whole scene when left out. */
	readonly root?: Object3D;
	/** The image the view is drawn into (an antialiasing pass's, say), when not the canvas: programs differ by target. */
	readonly target?: WebGLRenderTarget | null;
	/** When to start on what is hidden for now, an object a frame; right away when left out. */
	readonly later?: Promise<unknown>;
};

/** Compiles shaders ahead of the frames that draw them, without freezing the page. WebGL only. */
export class ShaderWarmer {
	/** The programs already read once. */
	private readonly warmed = new WeakSet<WebGLProgram>();

	public constructor(
		private readonly three: WebGLRenderer,
		private readonly scene: Scene,
		private readonly camera: () => Camera,
	) {}

	/**
	 * Compiles everything shown under `root` and reads each new program once, a frame apart: a driver finishes a program
	 * only when it is first read, which would otherwise freeze the first frame drawing them all. Where it cannot link in
	 * the background (no `KHR_parallel_shader_compile`: Firefox, most phones), everything asked at once would finish in one
	 * long freeze at that read, so each object is compiled on its own instead. Resolves once what is shown is ready;
	 * what is hidden is compiled afterwards, an object a frame, from `later` on, skipping what left the scene meanwhile.
	 * The scene is compiled as if visible, so a scene held back while it loads is warmed too.
	 */
	public async warmUp({ root = this.scene, target = null, later }: WarmUpOptions = {}): Promise<void> {
		const shown: Object3D[] = [];
		const hidden: Object3D[] = [];

		await nextFrame();

		root.traverse((object) => {
			if ((object as Mesh).material !== undefined) {
				(this.isShown(object) ? shown : hidden).push(object);
			}
		});

		if (this.three.extensions.has("KHR_parallel_shader_compile")) {
			await Promise.all(shown.map((object) => this.prepare(target, () => this.three.compileAsync(object, this.camera(), this.scene))));
			await this.warm(true);
		} else {
			for (const object of shown) {
				this.prepare(target, () => this.three.compile(object, this.camera(), this.scene));

				if (await this.warm(false)) {
					await nextFrame();
				}
			}
		}

		void this.compileLater(hidden, target, later);
	}

	private async compileLater(objects: readonly Object3D[], target: WebGLRenderTarget | null, later: Promise<unknown> | undefined): Promise<void> {
		await later;

		for (const object of objects) {
			if (!this.inScene(object)) {
				continue;
			}

			await this.prepare(target, () => this.three.compileAsync(object, this.camera(), this.scene));

			if (await this.warm(false)) {
				await nextFrame();
			}
		}
	}

	/** Whether the object and everything it hangs from is visible, the scene itself aside. */
	private isShown(object: Object3D): boolean {
		for (let at: Object3D | null = object; at !== null && at !== this.scene; at = at.parent) {
			if (!at.visible) {
				return false;
			}
		}

		return true;
	}

	private inScene(object: Object3D): boolean {
		let at: Object3D | null = object;

		while (at !== null && at !== this.scene) {
			at = at.parent;
		}

		return at === this.scene;
	}

	/** Runs a compile as if the whole scene were drawn into `target`. */
	private prepare<T>(target: WebGLRenderTarget | null, compile: () => T): T {
		const was = { target: this.three.getRenderTarget(), visible: this.scene.visible };

		this.three.setRenderTarget(target);
		this.scene.visible = true;

		try {
			return compile();
		} finally {
			this.scene.visible = was.visible;
			this.three.setRenderTarget(was.target);
		}
	}

	/** Reads each program not read yet once, a frame apart when `apart`; whether any was. */
	private async warm(apart: boolean): Promise<boolean> {
		let read = false;

		for (const program of this.three.info.programs ?? []) {
			if (!this.warmed.has(program)) {
				this.warmed.add(program);
				program.getUniforms();
				program.getAttributes();
				read = true;

				if (apart) {
					await nextFrame();
				}
			}
		}

		return read;
	}
}
