import { describe, expect, test } from "bun:test";

import { siteWorker } from "../../cli/deploy";

describe("siteWorker", () => {
	test("takes servers.json's site, else the name in client/wrangler.jsonc, else none", () => {
		const wrangler = '{\n\t// the client\n\t"name": "my-game",\n\t"compatibility_date": "2025-01-01"\n}';

		expect(siteWorker("other", wrangler)).toBe("other");
		expect(siteWorker(undefined, wrangler)).toBe("my-game");
		expect(siteWorker(undefined, undefined)).toBeUndefined();
	});
});
