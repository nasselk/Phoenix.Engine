import { isTextField } from "./utils/textField";
const ZOOM_KEYS = new Set(["+", "-", "=", "_", "0"]);
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "PageUp", "PageDown", "Home", "End"]);
const PRESSABLE = "button, [role='button'], a";
const VIEWPORT = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
export function native(options = {}) {
    const target = options.target ?? document;
    const undo = [];
    const on = (type, listener, node = target) => {
        node.addEventListener(type, listener, { passive: false });
        undo.push(() => node.removeEventListener(type, listener));
    };
    if (options.contextMenu !== false) {
        on("contextmenu", (event) => {
            if (!isTextField(event.target)) {
                event.preventDefault();
            }
        });
    }
    if (options.drag !== false) {
        on("dragstart", (event) => {
            if (!isTextField(event.target)) {
                event.preventDefault();
            }
        });
    }
    if (options.zoom !== false) {
        for (const gesture of ["gesturestart", "gesturechange", "gestureend"]) {
            on(gesture, (event) => event.preventDefault());
        }
        on("wheel", (event) => {
            if (event.ctrlKey) {
                event.preventDefault();
            }
        });
        on("keydown", (event) => {
            if ((event.ctrlKey || event.metaKey) && ZOOM_KEYS.has(event.key)) {
                event.preventDefault();
            }
        });
    }
    if (options.focus !== false) {
        on("keydown", (event) => {
            if (event.key === "Tab") {
                event.preventDefault();
            }
        });
        on("mousedown", (event) => {
            const element = event.target;
            if (element instanceof Element && element.closest(PRESSABLE) !== null && !isTextField(element)) {
                event.preventDefault();
            }
        });
    }
    if (options.scroll !== false) {
        on("keydown", (event) => {
            if (SCROLL_KEYS.has(event.key) && !isTextField(event.target)) {
                event.preventDefault();
            }
        });
    }
    if (options.viewport !== false) {
        let meta = document.querySelector('meta[name="viewport"]');
        if (meta === null) {
            meta = document.createElement("meta");
            meta.name = "viewport";
            document.head.appendChild(meta);
            undo.push(() => meta?.remove());
        }
        else {
            const previous = meta.content;
            undo.push(() => {
                if (meta !== null) {
                    meta.content = previous;
                }
            });
        }
        meta.content = VIEWPORT;
    }
    return () => {
        for (const off of undo) {
            off();
        }
        undo.length = 0;
    };
}
//# sourceMappingURL=native.js.map