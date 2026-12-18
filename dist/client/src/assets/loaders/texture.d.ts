import { type LoadingManager, type Texture } from "three";
import type { AssetLoader } from "../AssetManager";
import { type RequestOptions } from "./request";
export declare class TextureLoader implements AssetLoader<Texture> {
    private readonly loader;
    constructor(manager: LoadingManager, options?: RequestOptions);
    load(url: string): Promise<Texture>;
    /** Frees the GPU copy. The image stays in memory for as long as something still holds it. */
    unload(texture: Texture): void;
}
//# sourceMappingURL=texture.d.ts.map