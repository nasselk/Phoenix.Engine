import { warn } from "../../../shared/utils/logger";
import { Timeout } from "../../../shared/utils/timers/timer";
import { Platform, type PlatformOptions } from "./Platform";
import { loadScript } from "./script";

export interface NitroOptions extends PlatformOptions {
	/** The site's id in NitroPay, the number in its script's name (`ads-<site>.js`). */
	readonly site: number | string;
	/** How long a banner may take to show before it counts as unfilled, in milliseconds. 5000 by default. */
	readonly bannerTimeout?: number;
}

/** NitroPay's banner ads, on the game's own site. Never detected: pass it as `createPlatform`'s `fallback`. */
export class NitroPlatform extends Platform {
	public override readonly name = "nitro";

	private readonly site: number | string;
	private readonly bannerTimeout: number;

	public constructor(options: NitroOptions) {
		super(options);

		this.site = options.site;
		this.bannerTimeout = options.bannerTimeout ?? 5000;
	}

	private get nitro(): any {
		return (window as any).nitroAds;
	}

	protected override async start(): Promise<boolean> {
		const queue: unknown[] = [];

		(window as any).nitroAds ??= {
			createAd: (...args: unknown[]) => new Promise((resolve) => queue.push(["createAd", args, resolve])),
			addUserToken: (...args: unknown[]) => queue.push(["addUserToken", args]),
			queue,
		};

		if (!(await loadScript(`https://s.nitropay.com/ads-${this.site}.js`, { "data-cfasync": "false" }))) {
			warn("Platform", "NitroPay script failed to load");

			return false;
		}

		return true;
	}

	/** Shows a banner of this size in the element with this id: true once NitroPay has rendered it. */
	public override async requestBannerAd(id: string, width: number, height: number): Promise<boolean> {
		if (!(await this.ready)) return false;

		const container = document.querySelector<HTMLElement>(`#${id}`);

		if (!container) return false;

		const zoom = container.style.getPropertyValue("zoom");

		container.replaceChildren();
		container.style.setProperty("zoom", "1");
		container.style.setProperty("width", `${width}px`);
		container.style.setProperty("height", `${height}px`);
		container.style.setProperty("display", "none");

		return new Promise<boolean>((resolve) => {
			const onCreate = (event: Event): void => {
				if ((event as CustomEvent).detail?.id !== id) return;

				if (zoom) container.style.setProperty("zoom", zoom);

				container.style.setProperty("display", "block");
			};

			const onRendered = (event: Event): void => {
				if ((event as CustomEvent).detail?.adUnitCode === id) finish(true);
			};

			const finish = (shown: boolean): void => {
				timeout.clear();
				document.removeEventListener("nitroAds.createAd", onCreate);
				document.removeEventListener("nitroAds.rendered", onRendered);

				resolve(shown);
			};

			const timeout = new Timeout(() => finish(false), this.bannerTimeout);

			document.addEventListener("nitroAds.createAd", onCreate);
			document.addEventListener("nitroAds.rendered", onRendered);

			this.nitro.createAd(id, { sizes: [[width, height]], report: { enabled: false, icon: false, wording: "Report Ad", position: "bottom-right" } });
		});
	}

	/** Empties the banner in the element with this id; NitroPay has no call to remove them all. */
	public override async clearBannerAd(id?: string): Promise<void> {
		if (id !== undefined) document.querySelector<HTMLElement>(`#${id}`)?.replaceChildren();
	}
}
