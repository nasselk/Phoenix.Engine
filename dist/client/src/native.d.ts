export type NativeOptions = {
    readonly target?: Document | HTMLElement;
    readonly contextMenu?: boolean;
    readonly zoom?: boolean;
    readonly drag?: boolean;
    readonly viewport?: boolean;
    readonly focus?: boolean;
    readonly scroll?: boolean;
};
export declare function native(options?: NativeOptions): () => void;
//# sourceMappingURL=native.d.ts.map