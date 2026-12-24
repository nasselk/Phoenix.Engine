import { isTextField } from "./utils/textField";
/** Zoom shortcuts, on every layout: ctrl/⌘ with plus, minus or zero. */
const ZOOM_KEYS = new Set(["+", "-", "=", "_", "0"]);
/** The keys a browser scrolls the page with, by `KeyboardEvent.key`. */
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "PageUp", "PageDown", "Home", "End"]);
/** What a click presses without needing focus afterwards. */
const PRESSABLE = "button, [role='button'], a";
const VIEWPORT = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
/** Whether the wheel, turned over `from`, scrolls it or something it is in: one with room left that way. */
function scrolls(from, { deltaX, deltaY }) {
    const sideways = Math.abs(deltaX) > Math.abs(deltaY);
    const delta = sideways ? deltaX : deltaY;
    for (let element = from instanceof Element ? from : null; element !== null; element = element.parentElement) {
        const start = sideways ? element.scrollLeft : element.scrollTop;
        const room = delta < 0 ? start : (sideways ? element.scrollWidth - element.clientWidth : element.scrollHeight - element.clientHeight) - start;
        if (room >= 1) {
            const { overflowX, overflowY } = getComputedStyle(element);
            if (/auto|scroll/.test(sideways ? overflowX : overflowY)) {
                return true;
            }
        }
    }
    return false;
}
/**
 * What native.css cannot do on its own. Call it once the page exists, and keep what it hands back to
 * put every one of these behaviours back:
 *
 *   const stop = native();
 *
 * Everything is on unless it is turned off, and a text field is left alone throughout: its menu, its
 * selection and its own drag still work.
 */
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
        // Safari's pinch, which it reports as gestures of its own rather than as touches.
        for (const gesture of ["gesturestart", "gesturechange", "gestureend"]) {
            on(gesture, (event) => event.preventDefault());
        }
        // Ctrl with the wheel is how a desktop browser zooms, and a trackpad pinch arrives as one too.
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
        on("wheel", (event) => {
            if (event.cancelable && !event.ctrlKey && !scrolls(event.target, event)) {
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