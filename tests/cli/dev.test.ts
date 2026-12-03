import { describe, expect, test } from "bun:test";
import { parseDevOptions } from "../../cli/dev";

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
