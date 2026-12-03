import { afterEach, describe, expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setup } from "../../cli/setup";

const folders: string[] = [];

afterEach(() => {
	for (const folder of folders.splice(0)) {
		fs.rmSync(folder, { recursive: true, force: true });
	}
});

/** A game checkout with only its env template. */
function game(): string {
	const root = fs.mkdtempSync(path.join(tmpdir(), "game-"));

	folders.push(root);
	fs.mkdirSync(path.join(root, "server/env"), { recursive: true });
	fs.writeFileSync(path.join(root, "server/env/.env.template"), "PORT=3000\n");

	return root;
}

describe("setup", () => {
	test("creates server/env/.env from its template and the ssl folder, and keeps an .env that exists", () => {
		spyOn(console, "log").mockImplementation(() => {});

		const root = game();
		const env = path.join(root, "server/env/.env");

		setup(root);

		expect(fs.readFileSync(env, "utf-8")).toBe("PORT=3000\n");
		expect(fs.statSync(path.join(root, "server/ssl")).isDirectory()).toBe(true);

		fs.writeFileSync(env, "PORT=4000\n");
		setup(root);

		expect(fs.readFileSync(env, "utf-8")).toBe("PORT=4000\n");
	});

	test("refuses a folder that is not a game", () => {
		expect(() => setup(tmpdir())).toThrow("No server/env/.env.template");
	});
});
