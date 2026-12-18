import { TextureLoader as ThreeTextureLoader } from "three";
import { applyRequestOptions } from "./request";
export class TextureLoader {
    constructor(manager, options = {}) {
        this.loader = new ThreeTextureLoader(manager);
        applyRequestOptions(this.loader, options);
    }
    load(url) {
        return this.loader.loadAsync(url);
    }
    /** Frees the GPU copy. The image stays in memory for as long as something still holds it. */
    unload(texture) {
        texture.dispose();
    }
}
//# sourceMappingURL=texture.js.map