import { describe, expect, test } from "bun:test";
import path from "node:path";

import { servicePort } from "../../cli/config";
import { appName, planServers } from "../../cli/init-server";

describe("planServers", () => {
	test("lists each host once, with its own key or the shared one, and every port its instances and services use across targets", () => {
		const dir = path.resolve("scripts");
		const plans = planServers(
			{
				key: "../.keys/ssh",
				targets: {
					production: {
						servers: [
							{
								user: "ubuntu",
								host: "1.1.1.1",
								instances: [
									{ name: "eu-1", port: 443 },
									{ name: "eu-2", port: 8443 },
								],
							},
							{ user: "root", host: "2.2.2.2", key: "../.keys/other", instances: [{ name: "us-1" }] },
						],
					},
					beta: {
						services: { accounts: { user: "ubuntu", host: "3.3.3.3", port: 3100 }, api: { user: "ubuntu", host: "1.1.1.1", port: 8080 } },
						servers: [
							{
								user: "ubuntu",
								host: "1.1.1.1",
								instances: [
									{ name: "beta-1", port: 9443 },
									{ name: "beta-2", port: 443 },
								],
							},
						],
					},
				},
			},
			dir,
		);

		expect(plans).toEqual([
			{ host: "1.1.1.1", user: "ubuntu", key: path.resolve(dir, "../.keys/ssh"), ports: [443, 8443, 8080, 9443] },
			{ host: "2.2.2.2", user: "root", key: path.resolve(dir, "../.keys/other"), ports: [443] },
			{ host: "3.3.3.3", user: "ubuntu", key: path.resolve(dir, "../.keys/ssh"), ports: [3100] },
		]);
	});
});

describe("appName", () => {
	test("turns a package name into lowercase letters, digits and dashes, and falls back to game", () => {
		expect(appName("phoenix.engine-template")).toBe("phoenix-engine-template");
		expect(appName("@studio/My Game!")).toBe("studio-my-game");
		expect(appName(undefined)).toBe("game");
		expect(appName("___")).toBe("game");
	});
});

describe("servicePort", () => {
	test("takes the service's own port, else PORT in its env, and refuses a service with neither", () => {
		expect(servicePort("api", { user: "u", host: "h", port: 8080, env: { PORT: 9000 } }, ".")).toBe(8080);
		expect(servicePort("api", { user: "u", host: "h", env: { PORT: "9000" } }, ".")).toBe(9000);
		expect(() => servicePort("api", { user: "u", host: "h" }, ".")).toThrow("api");
	});
});
