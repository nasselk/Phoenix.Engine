import fs from "node:fs";
import path from "node:path";

import { localServices } from "./services";

const ENV_TEMPLATE = "server/env/.env.template";
const ENV_FILE = "server/env/.env";
const SSL_DIR = "server/ssl";
const KEYS_DIR = ".keys";
const GITHUB_KEYS = ".keys/github.json";

/** What the deploy needs in `.keys/`, and how to get each when it is missing. */
const KEYS = [
	{ file: "ssh", missing: "the SSH key the deploy logs into the servers with: make one with `ssh-keygen -t ed25519 -f .keys/ssh`, then add .keys/ssh.pub to each server's ~/.ssh/authorized_keys" },
	{ file: "ssl/cert.pem", missing: "the TLS certificate every container serves HTTPS with" },
	{ file: "ssl/key.pem", missing: "the TLS certificate's private key" },
];

/** `template` copied to `env`, unless `env` is already there. */
function copyEnv(root: string, template: string, env: string): void {
	if (fs.existsSync(path.join(root, env))) {
		console.log(`Kept ${env}, which already exists.`);
	} else {
		fs.copyFileSync(path.join(root, template), path.join(root, env));
		console.log(`Created ${env} from ${template}: edit it for this machine.`);
	}
}

/** `.keys/` and its `ssl/`, an empty `github.json` to fill in, and which keys the deploy still lacks: never an empty key, which would fail far from its cause. */
function keys(root: string): void {
	fs.mkdirSync(path.join(root, KEYS_DIR, "ssl"), { recursive: true });

	if (!fs.existsSync(path.join(root, GITHUB_KEYS))) {
		fs.writeFileSync(path.join(root, GITHUB_KEYS), `${JSON.stringify({ user: "", token: "" }, null, "\t")}\n`);
		console.log(`Created an empty ${GITHUB_KEYS}: fill in your GitHub user and a classic token with read:packages (plus repo for a private repository) before deploying.`);
	}

	for (const { file, missing } of KEYS) {
		if (!fs.existsSync(path.join(root, KEYS_DIR, file))) {
			console.log(`Missing ${KEYS_DIR}/${file}, for deploying: ${missing}.`);
		}
	}
}

/**
 * Prepare a fresh checkout of a game: server/env/.env from its .env.template, and each listed service's `env/.env`
 * from its own (`phoenix.services` in package.json), unless one is already there; the server/ssl folder for TLS
 * certificates; and `.keys/` for deploying, saying which keys it still lacks. Safe to run again.
 */
export function setup(root: string = process.cwd()): void {
	if (!fs.existsSync(path.join(root, ENV_TEMPLATE))) {
		throw new Error(`No ${ENV_TEMPLATE} in ${root}: run phoenix from the game's root folder.`);
	}

	const services = localServices(root);

	for (const service of services) {
		if (!fs.existsSync(path.join(root, service.template))) {
			throw new Error(`No ${service.template}: every service in phoenix.services needs its env template.`);
		}
	}

	copyEnv(root, ENV_TEMPLATE, ENV_FILE);

	for (const service of services) {
		copyEnv(root, service.template, service.env);
	}

	fs.mkdirSync(path.join(root, SSL_DIR), { recursive: true });
	keys(root);
}
