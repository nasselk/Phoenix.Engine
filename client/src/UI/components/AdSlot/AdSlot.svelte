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
