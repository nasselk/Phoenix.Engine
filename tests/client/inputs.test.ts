import { describe, expect, test } from "bun:test";

(globalThis as { Element?: unknown }).Element ??= class {};
(globalThis as { HTMLElement?: unknown }).HTMLElement ??= class {};
(globalThis as { KeyboardEvent?: unknown }).KeyboardEvent ??= class {
	public constructor(
		public readonly type: string,
		init: { key: string; code: string },
		public readonly key = init.key,
		public readonly code = init.code,
	) {}
};

const { InputSystem } = await import("../../client/src/controls/InputSystem");

type Handlers = { keydown(event: object): void; keyup(event: object): void; blur(): void };

function createInputs() {
	const inputs = new InputSystem({ binds: { jump: ["Space"], forward: ["KeyW", "ArrowUp"], emote: [] } });
	const handlers = (inputs as unknown as { handlers: Handlers }).handlers;
	const key = (code: string, repeat = false) => ({ code, key: code, repeat, target: null });

	return {
		inputs,
		down: (code: string, repeat?: boolean) => handlers.keydown(key(code, repeat)),
		up: (code: string) => handlers.keyup(key(code)),
		blur: () => handlers.blur(),
	};
}

describe("InputSystem", () => {
	test("keyLabel names a key by the game's names, then by what it prints on the player's layout, then by its code", async () => {
		const original = globalThis.navigator;

		Object.defineProperty(globalThis, "navigator", {
			value: {
				keyboard: {
					getLayoutMap: async () =>
						new Map([
							["KeyA", "q"],
							["Space", " "],
						]),
				},
			},
			configurable: true,
			writable: true,
		});

		try {
			const { inputs } = createInputs();

			expect(inputs.keyLabel("KeyA")).toBe("A");

			await inputs.layoutReady;

			expect(inputs.keyLabel("KeyA")).toBe("Q");
			expect(inputs.keyLabel("Space", { Space: "Espace" })).toBe("Espace");
			expect(inputs.keyLabel("Space")).toBe("Space");
			expect(inputs.keyLabel("Digit4")).toBe("4");
			expect(inputs.keyLabel("Pointer0", { Pointer0: "Left click" })).toBe("Left click");
		} finally {
			Object.defineProperty(globalThis, "navigator", { value: original, configurable: true, writable: true });
		}
	});

	test("an action starts and stops with its key", () => {
		const { inputs, down, up } = createInputs();
		const log: string[] = [];

		inputs.onActionStart("jump", () => log.push("start"));
		inputs.onActionStop("jump", () => log.push("stop"));

		down("Space");
		expect(inputs.isActionRunning("jump")).toBe(true);

		up("Space");
		expect(inputs.isActionRunning("jump")).toBe(false);
		expect(log).toEqual(["start", "stop"]);
	});

	test("a held key's repeats start it once", () => {
		const { inputs, down } = createInputs();
		let starts = 0;

		inputs.onActionStart("jump", () => starts++);

		down("Space");
		down("Space", true);
		down("Space");

		expect(starts).toBe(1);
	});

	test("either of two keys runs the action, until both are up", () => {
		const { inputs, down, up } = createInputs();

		down("KeyW");
		down("ArrowUp");
		up("KeyW");
		expect(inputs.isActionRunning("forward")).toBe(true);

		up("ArrowUp");
		expect(inputs.isActionRunning("forward")).toBe(false);
	});

	test("rebinding while a key is held keeps the count right", () => {
		const { inputs, down, up } = createInputs();

		down("KeyW");
		inputs.unmapActionFromKeys("forward");
		expect(inputs.isActionRunning("forward")).toBe(false);

		inputs.mapActionToKeys("forward", "KeyW");
		expect(inputs.isActionRunning("forward")).toBe(true);

		up("KeyW");
		expect(inputs.isActionRunning("forward")).toBe(false);
	});

	test("an action declared without keys works once bound", () => {
		const { inputs, down } = createInputs();

		inputs.mapActionToKeys("emote", "KeyE");
		down("KeyE");

		expect(inputs.isActionRunning("emote")).toBe(true);
	});

	test("losing focus releases everything", () => {
		const { inputs, down, blur } = createInputs();
		const stopped: string[] = [];

		inputs.onActionStop("forward", () => stopped.push("forward"));

		down("KeyW");
		blur();

		expect(inputs.isActionRunning("forward")).toBe(false);
		expect(inputs.isInputPressed("KeyW")).toBe(false);
		expect(stopped).toEqual(["forward"]);
	});

	test("every press reaches onPressInput, bound or not", () => {
		const { inputs, down } = createInputs();
		const pressed: string[] = [];

		inputs.onPressInput((event) => pressed.push(event.code));

		down("Space");
		down("KeyQ");

		expect(pressed).toEqual(["Space", "KeyQ"]);
	});

	test("an unknown action throws", () => {
		const { inputs } = createInputs();

		expect(() => inputs.mapActionToKeys("nope" as never, "KeyX")).toThrow('Unknown action "nope"');
	});

	describe("mouse buttons", () => {
		const mouse = (type: string, button = 0) => Object.assign(new Event(type), { button });

		function listening() {
			const previous = (globalThis as { window?: unknown }).window;
			const page = new EventTarget();
			const view = new EventTarget();

			(globalThis as { window?: unknown }).window = page;

			const inputs = new InputSystem({ binds: { fire: ["Pointer0"], aim: ["Pointer2"] } });

			inputs.init(view as unknown as HTMLElement);

			return {
				inputs,
				page,
				view,
				restore: () => {
					inputs.destroy();
					(globalThis as { window?: unknown }).window = previous;
				},
			};
		}

		test("count only when pressed on the view, not on the interface around it", () => {
			const { inputs, page, view, restore } = listening();

			page.dispatchEvent(mouse("mousedown"));
			expect(inputs.isActionRunning("fire")).toBe(false);

			view.dispatchEvent(mouse("mousedown"));
			expect(inputs.isActionRunning("fire")).toBe(true);

			page.dispatchEvent(mouse("mouseup"));
			expect(inputs.isActionRunning("fire")).toBe(false);

			restore();
		});

		test("a finger's tap is not one, a mouse click after it is", () => {
			const { inputs, page, view, restore } = listening();
			const pointer = (pointerType: string) => Object.assign(new Event("pointerdown"), { pointerType });

			page.dispatchEvent(pointer("touch"));
			view.dispatchEvent(mouse("mousedown"));
			expect(inputs.isActionRunning("fire")).toBe(false);

			page.dispatchEvent(mouse("mouseup"));
			page.dispatchEvent(pointer("mouse"));
			view.dispatchEvent(mouse("mousedown"));
			expect(inputs.isActionRunning("fire")).toBe(true);

			restore();
		});

		test("held together, each goes down and up on its own, in any order", () => {
			const { inputs, page, view, restore } = listening();

			view.dispatchEvent(mouse("mousedown", 0));
			view.dispatchEvent(mouse("mousedown", 2));
			expect(inputs.isActionRunning("fire")).toBe(true);
			expect(inputs.isActionRunning("aim")).toBe(true);

			page.dispatchEvent(mouse("mouseup", 0));
			expect(inputs.isActionRunning("fire")).toBe(false);
			expect(inputs.isActionRunning("aim")).toBe(true);

			page.dispatchEvent(mouse("mouseup", 2));
			expect(inputs.isActionRunning("aim")).toBe(false);

			restore();
		});
	});
});
