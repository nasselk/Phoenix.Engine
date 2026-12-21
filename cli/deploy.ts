import { spawn, type SpawnOptions } from "node:child_process";
import fs from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";

import { DEFAULT_PORT, type DeployConfig, type Environment, type EnvironmentSource, type Instance, loadServers, readEnvironment, type Server, SERVERS_PATH, type Service, servicePort, SSH_OPTIONS, sshPath, type SSL, type Target } from "./config";
import { add, commit, mirror, push, readGit, runGit, tag, tagExists } from "./git";

type Credentials = { ghUser: string; ghToken: string };

type CommandResult = { status: number | null; stdout: string; stderr: string };

type DeployResult = { instance: string; server: string; status: "success" | "failed"; error?: string };

/** Where a container is run from: who logs in, on which host. */
type Host = { user: string; host: string };

type WorkflowRun = { name: string; status: string; conclusion: string | null; html_url: string };

const SHARED_CONFIG_PATH = "./shared/config.json";
const PACKAGE_PATH = "./package.json";

const GH_CREDS_PATH = path.resolve(".keys/github.json");

let config: DeployConfig;
let CONFIG_DIR: string;

const WORKFLOW_NAME = "Push docker image";
const BUILD_POLL_INTERVAL_MS = 10_000;
const BUILD_DETECT_TIMEOUT_MS = 90_000;
const BUILD_TOTAL_TIMEOUT_MS = 30 * 60 * 1000;

/** What a service's host says when its container was already up to date. */
const UNCHANGED = "unchanged: kept running";

/** Files that are the protocol whatever changes in them: events, schemas, and the entity registries. A game adds its own with `protocol` in servers.json. */
export const PROTOCOL_FILES = ["shared/networking", "shared/config.json", "server/src/world/index.ts", "client/src/world/index.ts"];
/** Where entities are written and read: a change there is the protocol only when it touches their serialization. */
const ENTITY_FOLDERS = ["server/src/world", "client/src/world"];
const SERIALIZATION = /serialize|deserialize|writer\.|reader\./i;

/** Cloudflare's checks on a commit, one per Worker it builds from the repository: "Workers Builds: " and the Worker's `name` in its `wrangler.jsonc`. */
const WORKERS_CHECK = "Workers Builds: ";
const CLIENT_WRANGLER = "./client/wrangler.jsonc";
const SITE_DETECT_TIMEOUT_MS = 3 * 60 * 1000;

/** `v1.2.3` for production, `beta-v1.2.3` for any other deploy branch. */
function tagName(branch: string, version: string): string {
	return branch === "production" ? `v${version}` : `${branch}-v${version}`;
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/** One argument for the remote shell, which expands nothing inside single quotes. */
function quote(value: string | number): string {
	return `'${String(value).replace(/'/g, "'\\''")}'`;
}

// --- VERSION BUMP ---

function loadGhCreds(): Credentials | null {
	if (!fs.existsSync(GH_CREDS_PATH)) {
		console.warn(`⚠️  GitHub credentials file not found at ${GH_CREDS_PATH} — falling back to prompt.`);
		return null;
	}
	try {
		const { user, token } = JSON.parse(fs.readFileSync(GH_CREDS_PATH, "utf-8"));
		if (!user || !token) {
			console.warn(`⚠️  ${GH_CREDS_PATH} is missing "user" or "token" — falling back to prompt.`);
			return null;
		}
		return { ghUser: user, ghToken: token };
	} catch (err) {
		console.warn(`⚠️  Failed to parse ${GH_CREDS_PATH} (${messageOf(err)}) — falling back to prompt.`);
		return null;
	}
}

function nextVersion(version: string): string {
	const parts = version.split(".");
	const last = Number(parts.at(-1));

	if (!Number.isInteger(last)) return "";

	parts[parts.length - 1] = String(last + 1);

	return parts.join(".");
}

async function getInputs(): Promise<{ version: string; branch: string } & Credentials> {
	const rl = createInterface({ input, output });

	const current: string = JSON.parse(await readFile(PACKAGE_PATH, "utf-8")).version;
	const suggested = nextVersion(current);

	const version = (await rl.question(`Version to deploy (current ${current}) [${suggested}]: `)).trim() || suggested;
	if (!version || version === current) {
		console.error(`The version must change: every deploy is a new release.`);
		rl.close();
		process.exit(1);
	}

	const targets = Object.keys(config.targets ?? {});
	const branch = (await rl.question(`Branch to deploy to (${targets.join(" | ")} | any other) [production]: `)).trim() || "production";
	if (branch === "main") {
		console.error(`Deploying to main would push main onto itself: pick a deploy branch.`);
		rl.close();
		process.exit(1);
	}

	let creds = loadGhCreds();

	if (!creds) {
		console.log("\n--- GitHub Container Registry Authentication ---");
		const ghUser = (await rl.question("GitHub Username: ")).trim();
		const ghToken = (await rl.question("Personal Access Token (PAT): ")).trim();
		creds = { ghUser, ghToken };
	} else {
		console.log(`\n🔑 Using GitHub credentials from ${GH_CREDS_PATH} (user: ${creds.ghUser})`);
	}

	rl.close();
	return { version, branch, ...creds };
}

async function ask(question: string): Promise<string> {
	const rl = createInterface({ input, output });
	const answer = (await rl.question(question)).trim().toLowerCase();
	rl.close();
	return answer;
}

/** The release this branch last deployed, by its tag: the newest of `v*` for production, `<branch>-v*` otherwise. */
async function lastRelease(branch: string): Promise<string | null> {
	return readGit("describe", "--tags", "--abbrev=0", "--match", tagName(branch, "*")).catch(() => null);
}

/** What changed since `since` that a client and a server must agree on: the files that are the protocol whatever changed in them, and the entities whose serialization changed. */
async function protocolChanges(since: string): Promise<string[]> {
	const whole = (await readGit("diff", "--name-only", since, "HEAD", "--", ...PROTOCOL_FILES, ...(config.protocol ?? []))).split("\n").filter(Boolean);
	const entities = new Set<string>();
	let file = "";

	for (const line of (await readGit("diff", "-U0", since, "HEAD", "--", ...ENTITY_FOLDERS)).split("\n")) {
		if (line.startsWith("+++ b/")) {
			file = line.slice(6);
		} else if (/^[+-](?![+-])/.test(line) && SERIALIZATION.test(line)) {
			entities.add(file);
		}
	}

	return [...whole, ...entities];
}

/**
 * Whether this release changes the protocol, so `gameVersion` moves with it and every older client is told to reload.
 * A release that keeps it leaves the builds already out (a portal's, a tab left open) playing on the new servers.
 */
async function bumpsProtocol(branch: string): Promise<boolean> {
	const since = await lastRelease(branch);

	if (since === null) {
		console.log(`\nNo earlier release on ${branch}: gameVersion moves with this one.`);
		return true;
	}

	const changes = await protocolChanges(since);

	if (changes.length === 0) {
		console.log(`\nNothing a client and a server must agree on changed since ${since}.`);
		return (await ask(`Bump gameVersion anyway, cutting off every older client? [y/N]: `)) === "y";
	}

	console.log(`\nSince ${since}, these may change what a client and a server must agree on:\n${changes.map((change) => `  ${change}`).join("\n")}`);
	return (await ask(`Bump gameVersion, telling every older client (portal builds included) to reload? [Y/n]: `)) !== "n";
}

async function updateJson(filePath: string, key: string, version: string): Promise<void> {
	const cfg = JSON.parse(await readFile(filePath, "utf-8"));
	cfg[key] = version;
	await writeFile(filePath, JSON.stringify(cfg, null, "\t"), "utf-8");
}

// --- BUILD WAIT ---

async function ghFetch<T>(url: string, token: string): Promise<T> {
	const res = await fetch(url, {
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: "application/vnd.github+json",
			"X-GitHub-Api-Version": "2022-11-28",
		},
	});
	if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
	return res.json() as Promise<T>;
}

async function waitForBuild(repo: string, branch: string, sha: string, token: string): Promise<void> {
	const url = `https://api.github.com/repos/${repo}/actions/runs?head_sha=${sha}&branch=${encodeURIComponent(branch)}&event=push`;
	const start = Date.now();
	let detected = false;

	console.log(`\n⏳ Waiting for Docker build (sha ${sha.slice(0, 7)})...`);

	while (true) {
		const elapsed = Date.now() - start;
		if (elapsed > BUILD_TOTAL_TIMEOUT_MS) {
			throw new Error(`Build wait timed out after ${Math.round(elapsed / 60000)} min`);
		}

		const { workflow_runs } = await ghFetch<{ workflow_runs: WorkflowRun[] }>(url, token);
		const run = workflow_runs.find((r) => r.name === WORKFLOW_NAME);

		if (!run) {
			if (!detected && elapsed > BUILD_DETECT_TIMEOUT_MS) {
				throw new Error(`No "${WORKFLOW_NAME}" run started for ${branch}. Add the branch to .github/workflows/deploy.yaml, or give it no servers in ${SERVERS_PATH}.`);
			}
			console.log("  → Waiting for workflow to start...");
		} else {
			detected = true;
			if (run.status === "completed") {
				if (run.conclusion !== "success") {
					throw new Error(`Build ${run.conclusion}: ${run.html_url}`);
				}
				console.log(`✅ Build succeeded: ${run.html_url}`);
				return;
			}
			console.log(`  → Build ${run.status}...`);
		}

		await new Promise((r) => setTimeout(r, BUILD_POLL_INTERVAL_MS));
	}
}

/** The client's Worker: `site` in servers.json, else the `name` in `client/wrangler.jsonc`; none when neither says. */
export function siteWorker(site: string | undefined, wrangler: string | undefined): string | undefined {
	return site ?? (wrangler === undefined ? undefined : /"name"\s*:\s*"([^"]+)"/.exec(wrangler)?.[1]);
}

/**
 * Waits for Cloudflare's builds of the release's own commit, made by this deploy: the client's, which stops the deploy when it fails,
 * and any other Worker built from the repository, which only warns. A branch Cloudflare does not build has no
 * client check: after a few minutes without one, the deploy goes on.
 */
async function waitForSite(repo: string, branch: string, sha: string, token: string, worker: string): Promise<void> {
	const SITE_CHECK = `${WORKERS_CHECK}${worker}`;
	const url = `https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`;
	const start = Date.now();
	const told = new Set<string>();
	let detected = false;

	console.log(`\n⏳ Waiting for Cloudflare's builds of ${branch}...`);

	while (true) {
		const elapsed = Date.now() - start;

		if (elapsed > BUILD_TOTAL_TIMEOUT_MS) {
			throw new Error(`Cloudflare's build wait timed out after ${Math.round(elapsed / 60000)} min`);
		}

		const { check_runs } = await ghFetch<{ check_runs: WorkflowRun[] }>(url, token);
		const builds = check_runs.filter((check) => check.name.startsWith(WORKERS_CHECK));
		const site = builds.find((check) => check.name === SITE_CHECK);

		for (const build of builds) {
			if (build.status === "completed" && !told.has(build.name)) {
				told.add(build.name);

				const worker = build.name.slice(WORKERS_CHECK.length);

				if (build === site) {
					if (build.conclusion !== "success") {
						throw new Error(`Cloudflare's build of the client ${build.conclusion}: ${build.html_url}. The servers were left as they were.`);
					}

					console.log(`✅ Cloudflare built the client: ${build.html_url}`);
				} else if (build.conclusion !== "success") {
					console.warn(`⚠️  Cloudflare's build of ${worker} ${build.conclusion}: ${build.html_url}. The game deploys on without it.`);
				} else {
					console.log(`✅ Cloudflare built ${worker}: ${build.html_url}`);
				}
			}
		}

		detected ||= site !== undefined;

		if (!detected && elapsed > SITE_DETECT_TIMEOUT_MS) {
			console.log(`⚠️  No Cloudflare build of the client for ${branch}: going on without it.`);
			return;
		}

		const waiting = builds.filter((build) => build.status !== "completed");

		if (detected && waiting.length === 0) {
			return;
		}

		if (waiting.length > 0) {
			console.log(`  → Cloudflare building ${waiting.map((build) => build.name.slice(WORKERS_CHECK.length)).join(", ")}...`);
		}

		await new Promise((r) => setTimeout(r, BUILD_POLL_INTERVAL_MS));
	}
}

// --- SERVER DEPLOY ---

/** Runs a target's `after` commands in order, each in the game's shell; answers how many failed, never stopping the deploy. */
async function runAfter(commands: readonly string[], version: string, release: string, branch: string): Promise<number> {
	let failed = 0;

	for (const command of commands) {
		console.log(`\n▶ ${command}`);

		const status = await new Promise<number | null>((resolve, reject) => {
			const child = spawn(command, { shell: true, stdio: "inherit", env: { ...process.env, DEPLOY_VERSION: version, DEPLOY_RELEASE: release, DEPLOY_BRANCH: branch } });
			child.on("close", resolve);
			child.on("error", reject);
		}).catch(() => null);

		if (status !== 0) {
			console.error(`❌ ${command} failed: the deploy goes on without it.`);
			failed++;
		}
	}

	return failed;
}

function runCommand(cmd: string, args: string[], options: SpawnOptions & { input?: string } = {}): Promise<CommandResult> {
	return new Promise((resolve, reject) => {
		const { input: stdinText, ...spawnOptions } = options;
		const child = spawn(cmd, args, { ...spawnOptions, shell: false, stdio: ["pipe", "pipe", "pipe"] });
		let stdout = "";
		let stderr = "";

		child.stdin.end(stdinText ?? "");

		child.stdout.on("data", (data: Buffer) => (stdout += data.toString()));
		child.stderr.on("data", (data: Buffer) => (stderr += data.toString()));

		const timeout = setTimeout(
			() => {
				child.kill("SIGKILL");
				reject(new Error(`Command timeout after 5 minutes: ${cmd} ${args.join(" ")}`));
			},
			5 * 60 * 1000,
		);

		child.on("close", (status) => {
			clearTimeout(timeout);
			resolve({ status, stdout, stderr });
		});

		child.on("error", (err) => {
			clearTimeout(timeout);
			reject(err);
		});
	});
}

function getEnvironment(envInput?: EnvironmentSource): Environment {
	return readEnvironment(envInput, CONFIG_DIR);
}

/** Copies a container's certificates to its host, and answers the flag mounting them read-only at `mount`; nothing without certificates. */
async function syncSSL(name: string, ssl: SSL | undefined, server: Host, sshKey: string, mount: string): Promise<string> {
	if (!ssl?.key || !ssl?.cert) return "";

	const localKey = path.resolve(CONFIG_DIR, ssl.key);
	const localCert = path.resolve(CONFIG_DIR, ssl.cert);
	const remoteDir = `/home/${server.user}/.ssl_${name}`;

	if (!fs.existsSync(localKey)) {
		throw new Error(`[${name}] SSL key not found at: ${localKey}`);
	}
	if (!fs.existsSync(localCert)) {
		throw new Error(`[${name}] SSL cert not found at: ${localCert}`);
	}

	const remoteTarget = `${server.user}@${server.host}`;
	const sshOpts = ["-i", sshPath(sshKey), ...SSH_OPTIONS];

	const mkdirResult = await runCommand("ssh", [...sshOpts, remoteTarget, `mkdir -p ${quote(remoteDir)}`]);
	if (mkdirResult.status !== 0) {
		throw new Error(`[${name}] Failed to create remote dir ${remoteDir}: ${mkdirResult.stderr}`);
	}

	const keyResult = await runCommand("scp", [...sshOpts, localKey, `${remoteTarget}:${remoteDir}/key.pem`]);
	if (keyResult.status !== 0) {
		throw new Error(`[${name}] Failed to SCP key to ${remoteTarget}: ${keyResult.stderr}`);
	}

	const certResult = await runCommand("scp", [...sshOpts, localCert, `${remoteTarget}:${remoteDir}/cert.pem`]);
	if (certResult.status !== 0) {
		throw new Error(`[${name}] Failed to SCP cert to ${remoteTarget}: ${certResult.stderr}`);
	}

	return `--volume ${quote(`${remoteDir}:${mount}:ro`)}`;
}

// The container shares the host's network, so Docker opens nothing: the host's own firewall has to let the port in.
// ufw or firewalld, whichever is active; a host with neither lets everything in already. Allowing a port twice is a no-op.
function getFirewallCommand(port: number): string {
	const sudo = `$([ "$(id -u)" -eq 0 ] || echo sudo -n)`;

	return `if command -v ufw >/dev/null 2>&1 && ${sudo} ufw status | grep -q 'Status: active'; then ${sudo} ufw allow ${port}/tcp; elif command -v firewall-cmd >/dev/null 2>&1 && ${sudo} firewall-cmd --state >/dev/null 2>&1; then ${sudo} firewall-cmd --permanent --add-port=${port}/tcp && ${sudo} firewall-cmd --reload; fi`;
}

function envFlagsOf(envObj: Environment): string {
	return Object.entries(envObj)
		.map(([k, v]) => {
			if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) {
				throw new Error(`Invalid environment variable name: ${JSON.stringify(k)}`);
			}

			return `--env ${quote(`${k}=${v}`)}`;
		})
		.join(" ");
}

function getDockerCommand(instance: Instance, fullImage: string, envObj: Environment, sslFlag: string, ghUser: string, source: string): string {
	const envFlags = envFlagsOf(envObj);

	const cpuShares = `--cpu-shares=${quote(instance.cpuShares || 1024)}`;
	const ulimitFiles = `--ulimit nofile=1000000:1000000`;
	const networkMode = `--network host`;
	const dataVolume = `--volume ${quote(`${instance.name}-data:/app/server/data`)}`;

	// Cap RAM per lobby so a runaway can only kill its own container instead of
	// exhausting host memory and taking the co-located lobbies with it.
	// memory-swap is set equal to memory, which disables swap: a realtime game
	// loop that starts swapping would stall far worse than it would by dying.
	const memory = instance.memory || "2g";
	const memoryLimits = `--memory=${quote(memory)} --memory-swap=${quote(memory)}`;

	return [
		`DOCKER_CONFIG="$(mktemp -d)"`,
		`export DOCKER_CONFIG`,
		`trap 'rm -rf "$DOCKER_CONFIG"' EXIT`,
		`trap 'exit 1' HUP INT TERM`,
		`(${getFirewallCommand(Number(envObj.PORT ?? DEFAULT_PORT))})`,
		`docker login ghcr.io -u ${quote(ghUser)} --password-stdin`,
		`docker pull ${quote(fullImage)}`,
		`(docker rm -f ${quote(instance.name)} || true)`,
		`docker run -d \
            --name ${quote(instance.name)} \
            ${networkMode} \
            ${cpuShares} \
            ${memoryLimits} \
            ${ulimitFiles} \
            ${envFlags} \
            ${sslFlag} \
            ${dataVolume} \
            --restart always \
            ${quote(fullImage)}`,
		`docker image prune -af --filter ${quote(`label=org.opencontainers.image.source=${source}`)}`,
	].join(" && ");
}

/**
 * A service's container: pulled from its branch's tag (its image may be built only when the service changed, so
 * a commit's own tag may not exist), and restarted only when its image or settings changed, so a release that
 * leaves it alone never restarts it. Its settings' hash is kept on the container as a label.
 */
function getServiceCommand(containerName: string, service: Service, fullImage: string, envObj: Environment, sslFlag: string, ghUser: string, source: string): string {
	const name = quote(containerName);
	const image = quote(fullImage);
	const memory = quote(service.memory || "1g");
	const settings = new Bun.CryptoHasher("sha256").update(JSON.stringify([envObj, sslFlag])).digest("hex");
	const inspect = (format: string) => `"$(docker inspect -f ${quote(format)} ${name} 2>/dev/null)"`;
	const unchanged = [`[ ${inspect("{{.State.Running}}")} = true ]`, `[ ${inspect("{{.Image}}")} = "$(docker image inspect -f '{{.Id}}' ${image})" ]`, `[ ${inspect('{{index .Config.Labels "settings"}}')} = ${quote(settings)} ]`].join(" && ");
	const run = `(docker rm -f ${name} || true) && docker run -d --name ${name} --network host --memory=${memory} --memory-swap=${memory} --label ${quote(`settings=${settings}`)} ${envFlagsOf(envObj)} ${sslFlag} --restart always ${image}`;

	return [
		`DOCKER_CONFIG="$(mktemp -d)"`,
		`export DOCKER_CONFIG`,
		`trap 'rm -rf "$DOCKER_CONFIG"' EXIT`,
		`trap 'exit 1' HUP INT TERM`,
		`(${getFirewallCommand(Number(envObj.PORT))})`,
		`docker login ghcr.io -u ${quote(ghUser)} --password-stdin`,
		`docker pull ${image}`,
		`if ${unchanged}; then echo ${quote(UNCHANGED)}; else ${run}; fi`,
		`docker image prune -af --filter ${quote(`label=org.opencontainers.image.source=${source}`)}`,
	].join(" && ");
}

function runRemote(server: Host, sshKey: string, command: string, stdinText?: string): Promise<CommandResult> {
	return runCommand("ssh", ["-i", sshPath(sshKey), ...SSH_OPTIONS, `${server.user}@${server.host}`, command], { input: stdinText });
}

async function deployInstance(instance: Instance, server: Server, fullImage: string, finalEnv: Environment, { ghUser, ghToken }: Credentials, sshKey: string, source: string): Promise<DeployResult> {
	console.log(`Deploying [${instance.name}] on ${server.host} | Image: ${fullImage}`);

	try {
		let sslFlag: string;

		try {
			console.log(`  → Syncing SSL certificates...`);
			sslFlag = await syncSSL(instance.name, instance.ssl || server.ssl || config.ssl, server, sshKey, "/app/server/ssl");
		} catch (sslError) {
			throw new Error(`SSL sync failed: ${messageOf(sslError)}`, { cause: sslError });
		}

		const dockerCmd = getDockerCommand(instance, fullImage, finalEnv, sslFlag, ghUser, source);
		console.log(`  → Deploying container...`);
		const result = await runRemote(server, sshKey, dockerCmd, `${ghToken}\n`);

		if (result.status === 0) {
			console.log(`✅ Success: ${instance.name} is running.`);
			return { instance: instance.name, server: server.host, status: "success" };
		}

		throw new Error(`Docker command failed: ${result.stderr || result.stdout || "Unknown error"}`);
	} catch (error) {
		console.error(`❌ Error deploying ${instance.name} on ${server.host}: ${messageOf(error)}`);
		return { instance: instance.name, server: server.host, status: "failed", error: messageOf(error) };
	}
}

/** Restarts every game server instance of a target; answers how many failed. */
async function deployToServers(target: Target, image: string, tag: string, credentials: Credentials, source: string): Promise<number> {
	const rootEnv = getEnvironment(target.env ?? config.env);

	const allPromises: Promise<DeployResult>[] = [];

	for (const server of target.servers) {
		console.log(`\nProcessing Server: ${server.name || server.host}`);
		const sshKey = path.resolve(CONFIG_DIR, server.key || config.key);
		const serverEnv = { ...rootEnv, ...getEnvironment(server.env) };

		for (const instance of server.instances) {
			const fullImage = `${image}:${instance.version || server.version || tag}`;
			const finalEnv = { ...serverEnv, ...getEnvironment(instance.env), ...(instance.port ? { PORT: instance.port } : {}) };

			allPromises.push(deployInstance(instance, server, fullImage, finalEnv, credentials, sshKey, source));
		}
	}

	console.log(`\n⏳ Running ${allPromises.length} deployments in parallel...`);
	const results = await Promise.allSettled(allPromises);

	const successful = results.filter((r) => r.status === "fulfilled" && r.value.status === "success").length;
	const failed = results.length - successful;

	console.log(`\n📊 Game servers:`);
	console.log(`   ✅ Successful: ${successful}`);
	console.log(`   ❌ Failed: ${failed}`);

	return failed;
}

/** Brings a service up to its branch's image and settings; answers 1 when that failed. */
async function deployService(id: string, service: Service, repo: string, branch: string, { ghUser, ghToken }: Credentials, source: string): Promise<number> {
	const name = service.name ?? id;
	const fullImage = `ghcr.io/${repo.toLowerCase()}-${id}:${branch}`;
	const sshKey = path.resolve(CONFIG_DIR, service.key || config.key);

	console.log(`\nDeploying [${name}] on ${service.host} | Image: ${fullImage}`);

	try {
		const env: Environment = { ...getEnvironment(service.env), PORT: servicePort(id, service, CONFIG_DIR) };

		console.log(`  → Syncing SSL certificates...`);
		const sslFlag = await syncSSL(name, service.ssl || config.ssl, service, sshKey, `/app/${id}/ssl`);

		console.log(`  → Deploying container...`);
		const result = await runRemote(service, sshKey, getServiceCommand(name, service, fullImage, env, sslFlag, ghUser, source), `${ghToken}\n`);

		if (result.status !== 0) {
			throw new Error(`Docker command failed: ${result.stderr || result.stdout || "Unknown error"}`);
		}

		console.log(result.stdout.includes(UNCHANGED) ? `✅ ${name} was up to date: kept running.` : `✅ Success: ${name} is running.`);

		return 0;
	} catch (error) {
		console.error(`❌ Error deploying ${name} on ${service.host}: ${messageOf(error)}`);

		return 1;
	}
}

// --- MAIN ---

async function readRepository(): Promise<string> {
	const url = await readGit("remote", "get-url", "origin");
	const match = /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/.exec(url);

	if (!match?.[1]) {
		throw new Error(`origin is not a GitHub repository: ${url}`);
	}

	return match[1];
}

/**
 * Ship `main` as it is on GitHub: bump the version (and `gameVersion` when the protocol changed), tag it, move the deploy
 * branch to it (Cloudflare builds the client from there, GitHub Actions the server's and services' images), run the
 * target's `after` commands, then, once the images and the client are built, restart that branch's game servers on the
 * new image and bring each of its services up to date.
 */
export async function deploy(): Promise<void> {
	({ config, dir: CONFIG_DIR } = loadServers());

	const { version, branch, ...credentials } = await getInputs();
	const target: Target = config.targets?.[branch] ?? { servers: [] };
	const services = Object.entries(target.services ?? {});
	const repo = await readRepository();
	const image = `ghcr.io/${repo.toLowerCase()}-server`;

	await runGit("switch", "main").catch(() => {
		console.error("Failed to switch to main branch");
		process.exit(1);
	});

	if ((await readGit("status", "--porcelain")) !== "") {
		console.error("The working tree has uncommitted changes. Commit or stash them first: a deploy ships main as it is on GitHub.");
		process.exit(1);
	}

	await runGit("pull", "--ff-only");

	const release = tagName(branch, version);

	if (await tagExists(release)) {
		console.error(`The tag ${release} already exists: pick another version.`);
		process.exit(1);
	}

	const protocol = await bumpsProtocol(branch);

	await Promise.all([protocol && updateJson(SHARED_CONFIG_PATH, "gameVersion", version), updateJson(PACKAGE_PATH, "version", version)]);

	console.log(protocol ? `\nUpdated version and gameVersion to ${version}` : `\nUpdated version to ${version}, gameVersion kept: older clients keep playing`);

	await add(SHARED_CONFIG_PATH, PACKAGE_PATH);

	await commit(`chore: bump version to ${version}`);
	await push();
	await tag(release, `Deploy ${version} to ${branch}`);
	await mirror("main", branch);

	const sha = await readGit("rev-parse", "HEAD");

	console.log(`\nVersion ${version} pushed to main, tagged ${release}, and ${branch} moved to it (${sha.slice(0, 7)}). Cloudflare builds the client from ${branch}.`);

	const afterFailures = await runAfter(target.after ?? [], version, release, branch);

	if (target.servers.length === 0 && services.length === 0) {
		console.log(`No servers or services for ${branch} in ${SERVERS_PATH}: nothing else to deploy.`);

		if (afterFailures > 0) {
			process.exit(1);
		}

		return;
	}

	const worker = siteWorker(config.site, fs.existsSync(CLIENT_WRANGLER) ? fs.readFileSync(CLIENT_WRANGLER, "utf-8") : undefined);

	// The servers restart only once the site serves the client built for them, so players meet the new protocol on both at once.
	await Promise.all([waitForBuild(repo, branch, sha, credentials.ghToken), worker === undefined ? undefined : waitForSite(repo, branch, sha, credentials.ghToken, worker)]);

	const source = `https://github.com/${repo}`;
	const failures = [afterFailures, target.servers.length > 0 ? await deployToServers(target, image, sha, credentials, source) : 0];

	// After the game servers, one at a time, never with them: on a host they share, two pulls at once trip over each other in Docker's image store.
	for (const [id, service] of services) {
		failures.push(await deployService(id, service, repo, branch, credentials, source));
	}

	if (failures.some((failed) => failed > 0)) {
		process.exit(1);
	}
}
