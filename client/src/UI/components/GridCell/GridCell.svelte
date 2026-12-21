<script module lang="ts">
	export type { GridCellProps, GridDirection, GridPosition } from "../GridLayout/GridLayout.types";
</script>

<script lang="ts">
	import { useGrid } from "../GridLayout/grid.svelte";
	import type { GridCellProps } from "../GridLayout/GridLayout.types";

	const props: GridCellProps = $props();

	const grid = useGrid();

	$effect(() => {
		grid.add(props);

		return () => grid.remove(props);
	});
</script>
