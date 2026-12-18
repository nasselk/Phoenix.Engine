import type { GridCellProps, GridDirection, GridPosition } from "./GridLayout.types";
/** Each cell's default direction and layer, in reading order. */
export declare const GRID_DEFAULTS: Readonly<Record<GridPosition, {
    readonly direction: GridDirection;
    readonly z: number;
}>>;
export declare const GRID_POSITIONS: GridPosition[];
/** Pushes a cell's content toward its own corner or edge, whichever way the cell stacks it. */
export declare function alignment(at: GridPosition, direction: GridDirection): {
    readonly justify: string;
    readonly align: string;
};
/** The `GridCell`s of one `GridLayout`, as their live props, in the order they were created. */
export declare class GridRegistry {
    cells: GridCellProps[];
    add(cell: GridCellProps): void;
    remove(cell: GridCellProps): void;
}
export declare function provideGrid(): GridRegistry;
export declare function useGrid(): GridRegistry;
//# sourceMappingURL=grid.svelte.d.ts.map