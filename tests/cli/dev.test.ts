import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { parseDevOptions } from "../../cli/dev";
import { localServices } from "../../cli/services";

describe("parseDevOptions", () => {
	test("reads the ports and --no-open in any order, opening the browser by default", () => {
		expect(parseDevOptions([])).toEqual({ open: true });
		expect(parseDevOptions(["--no-open", "--client-port", "5199", "--port", "3199"])).toEqual({ open: false, port: 3199, clientPort: 5199 });
	});

	test("refuses an unknown option or a port that is not one", () => {
		expect(() => parseDevOptions(["--host"])).toThrow("Unknown option");
		expect(() => parseDevOptions(["--port"])).toThrow("needs a port number");
		expect(() => parseDevOptions(["--port", "abc"])).toThrow("needs a port number");
		expect(() => parseDevOptions(["--client-port", "70000"])).toThrow("needs a port number");
	});
});

describe("localServices", () => {
	test("lists the services package.json names under phoenix.services, none without it, and refuses a name that is not a folder", () => {
		const root = fs.mkdtempSync(path.join(tmpdir(), "game-"));
		const write = (json: unknown) => fs.writeFileSync(path.join(root, "package.json"), JSON.stringify(json));

		try {
			write({ name: "game" });
			expect(localServices(root)).toEqual([]);

			write({ phoenix: { services: ["accounts"] } });
			expect(localServices(root)).toEqual([{ id: "accounts", entry: "accounts/src/index.ts", env: "accounts/env/.env", template: "accounts/env/.env.template" }]);

			write({ phoenix: { services: ["../evil"] } });
			expect(() => localServices(root)).toThrow("phoenix.services");
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});
});
