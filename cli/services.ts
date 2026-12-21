import fs from "node:fs";
import path from "node:path";

/** A service the game runs beside its game server, from its own folder: `<id>/src/index.ts`, with its settings in `<id>/env/.env`. */
export type LocalService = { id: string; entry: string; env: string; template: string };

/** The services the game's `package.json` lists under `phoenix.services`, each a folder at its root. */
export function localServices(root: string): LocalService[] {
	const file = path.join(root, "package.json");
	const ids: unknown = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf-8")).phoenix?.services : undefined;

	if (ids === undefined) {
		return [];
	}

	if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && /^[a-z0-9][a-z0-9-]*$/.test(id))) {
		throw new Error(`phoenix.services in package.json must list folder names in lowercase letters, digits and dashes.`);
	}

	return ids.map((id) => ({ id, entry: `${id}/src/index.ts`, env: `${id}/env/.env`, template: `${id}/env/.env.template` }));
}
