import type { Loader } from "three";
export type RequestOptions = {
    readonly crossOrigin?: string;
    /** Sent with every request, like an authorization token for a private CDN. */
    readonly headers?: Readonly<Record<string, string>>;
};
export declare function applyRequestOptions(loader: Pick<Loader, "setCrossOrigin" | "setRequestHeader">, { crossOrigin, headers }: RequestOptions): void;
//# sourceMappingURL=request.d.ts.map