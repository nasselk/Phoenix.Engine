<script lang="ts">
	import { onMount } from "svelte";
	import type { AdSlotProps } from "./AdSlot.types";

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

{#if ads.requestBannerAd}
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
		border: calc(3 * var(--m, var(--px))) dashed
			color-mix(in srgb, var(--ui-ink) 45%, transparent);
		background: color-mix(in srgb, var(--ui-paper) 35%, transparent);
		color: var(--ui-text-ink-dim);
		font-family: var(--ui-font-display);
		font-size: calc(22 * var(--m, var(--px)));
	}
</style>
