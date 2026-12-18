import type { Component } from "svelte";
export interface EditorBarProps<T extends string> {
    /** What the bar is for, read by screen readers. */
    label: string;
    items: readonly {
        id: T;
        label: string;
        icon: Component<any>;
    }[];
    /** `one`: a single button active at a time, marked by a sliding highlight, like tools. `many`: each button on or off by itself, like toggles. */
    mode: "one" | "many";
    active: (id: T) => boolean;
    onpick: (id: T) => void;
}
declare function $$render<T extends string>(): {
    props: EditorBarProps<T>;
    exports: {};
    bindings: "";
    slots: {};
    events: {};
};
declare class __sveltets_Render<T extends string> {
    props(): ReturnType<typeof $$render<T>>['props'];
    events(): ReturnType<typeof $$render<T>>['events'];
    slots(): ReturnType<typeof $$render<T>>['slots'];
    bindings(): "";
    exports(): {};
}
interface $$IsomorphicComponent {
    new <T extends string>(options: import('svelte').ComponentConstructorOptions<ReturnType<__sveltets_Render<T>['props']>>): import('svelte').SvelteComponent<ReturnType<__sveltets_Render<T>['props']>, ReturnType<__sveltets_Render<T>['events']>, ReturnType<__sveltets_Render<T>['slots']>> & {
        $$bindings?: ReturnType<__sveltets_Render<T>['bindings']>;
    } & ReturnType<__sveltets_Render<T>['exports']>;
    <T extends string>(internal: unknown, props: ReturnType<__sveltets_Render<T>['props']> & {}): ReturnType<__sveltets_Render<T>['exports']>;
    z_$$bindings?: ReturnType<__sveltets_Render<any>['bindings']>;
}
declare const EditorBar: $$IsomorphicComponent;
type EditorBar<T extends string> = InstanceType<typeof EditorBar<T>>;
export default EditorBar;
//# sourceMappingURL=EditorBar.d.svelte.ts.map