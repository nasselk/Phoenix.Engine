import { Quaternion } from "three";
import { configureTextBuilder, preloadFont as preloadTroikaFont, Text as TroikaText } from "troika-three-text";
const DEFAULTS = {
    anchorX: "center",
    anchorY: "middle",
    color: 0xffffff,
    outlineWidth: "6%",
    outlineColor: 0x000000,
};
const parentRotation = new Quaternion();
/**
 * Crisp text in the scene at any distance or zoom: glyphs are signed distance fields laid out in a
 * worker, drawn by troika-three-text. It is a mesh like any other, so it is added to a group, moves
 * with it and hides behind whatever is in front of it.
 */
export class Text extends TroikaText {
    constructor(text = "", { billboard = false, ...options } = {}) {
        super();
        Object.assign(this, DEFAULTS, options);
        this.text = text;
        this.billboard = billboard;
    }
    onBeforeRender(renderer, scene, camera, geometry, material, group) {
        if (this.billboard) {
            camera.getWorldQuaternion(this.quaternion);
            if (this.parent !== null) {
                this.quaternion.premultiply(this.parent.getWorldQuaternion(parentRotation).invert());
            }
            this.updateMatrixWorld();
        }
        super.onBeforeRender(renderer, scene, camera, geometry, material, group);
    }
    /** Take it out of the scene and free its geometry. */
    destroy() {
        this.removeFromParent();
        this.dispose();
    }
}
/** Fetch a font and build the glyphs for these characters ahead of time, so the first text using them is not a frame late. */
export function preloadFont(font, characters = "") {
    return new Promise((resolve) => {
        preloadTroikaFont({ font, characters: typeof characters === "string" ? characters : [...characters] }, resolve);
    });
}
const LATIN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;!?'\"-_()[]";
/**
 * Loads fonts through the asset manager, so they count toward its progress:
 *
 *   engine.assets.register("font", fontLoader());
 *   await engine.assets.load("font", "ui", "/fonts/Inter.woff");
 *   new Text("Hello", { font: engine.assets.get("font", "ui") });
 */
export function fontLoader(characters = LATIN) {
    return {
        load: async (url) => {
            await preloadFont(url, characters);
            return url;
        },
    };
}
/** Settings every text shares. Only takes effect before the first text is laid out. */
export function configureText(config) {
    configureTextBuilder(config);
}
//# sourceMappingURL=Text.js.map