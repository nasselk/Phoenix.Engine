<script module lang="ts">
	/** What shows banner ads: a game's platform SDK. Without `requestBannerAd`, an `AdSlot` draws nothing. */
	export interface BannerAds {
		/** Fill the element with this id with a `width` × `height` banner; resolves whether one was shown. */
		requestBannerAd?(id: string, width: number, height: number): Promise<boolean>;
		/** Empty the element with this id. */
		clearBannerAd?(id?: string): Promise<void>;
	}

	export interface AdSlotProps {
		/** The slot element's id, which the ad network fills. Unique on the page. */
		id: string;
		/** Who shows the ad. */
		ads: BannerAds;
		/** How wide the slot is drawn, as any CSS length: the banner is zoomed to fit it. */
		width?: string;
		/** The banner's size in pixels, as the ad network serves it. */
		dimensions?: { readonly width: number; readonly height: number };
		/** Whether to draw a placeholder when the ad network doesn't provide a banner. */
		placeholder?: boolean;
		/** Runs once the slot is on the page, instead of requesting a banner; what it returns runs when the slot goes. */
		onmount?: (element: HTMLDivElement) => void | (() => void);
	}
</script>

<script lang="ts">
	import { onMount } from "svelte";

	const {
		id,
		ads,
		width = "300px",
		dimensions = { width: 300, height: 250 },
		placeholder = false,
		onmount = () => {
			ads.requestBannerAd?.(id, dimensions.width, dimensions.height);

			return () => ads.clearBannerAd?.(id);
		},
	}: AdSlotProps = $props();

	let element: HTMLDivElement | undefined = $state();

	onMount(() => (element ? onmount(element) : undefined));
</script>

{#if ads.requestBannerAd || placeholder}
	<div
		class="adSlot {placeholder && 'placeholder'}"
		bind:this={element}
		{id}
		style={`width: ${dimensions.width}px; height: ${dimensions.height}px; zoom: calc(${width} / ${dimensions.width}px);`}
	></div>
{/if}

<style>
	.adSlot {
		pointer-events: auto;
	}

	.placeholder {
		box-sizing: border-box;
		border: 3px dashed var(--ad-placeholder-ink, rgb(0 0 0 / 0.45));
		background: var(--ad-placeholder-fill, rgb(255 255 255 / 0.35));
	}
</style>
