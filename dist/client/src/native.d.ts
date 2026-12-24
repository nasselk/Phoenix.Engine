export type NativeOptions = {
    /** Where to listen. The document by default, so nothing in the page is missed. */
    readonly target?: Document | HTMLElement;
    /** Drop the right-click menu, except in a text field. */
    readonly contextMenu?: boolean;
    /** Drop every way to zoom: Safari's pinch, ctrl with the wheel, and the keyboard shortcuts. */
    readonly zoom?: boolean;
    /** Drop dragging images and links out of the page. */
    readonly drag?: boolean;
    /** Write the viewport meta tag phones need, which is what stops pinch zoom there. */
    readonly viewport?: boolean;
    /**
     * Drop Tab moving focus from one control to the next, and clicking a button or link taking focus, so
     * the game's keys (Space, Enter) never press the last one clicked again. Text fields still focus.
     */
    readonly focus?: boolean;
    /**
     * Drop the arrow keys, Space, Page Up, Page Down, Home and End scrolling the page, outside a text field, and the
     * wheel, outside a list with room to scroll. A game framed by another page (a portal's iframe) has nothing of its
     * own to scroll, so without it they scroll the page around it. The keys and the wheel still reach the game.
     */
    readonly scroll?: boolean;
};
/**
 * What native.css cannot do on its own. Call it once the page exists, and keep what it hands back to
 * put every one of these behaviours back:
 *
 *   const stop = native();
 *
 * Everything is on unless it is turned off, and a text field is left alone throughout: its menu, its
 * selection and its own drag still work.
 */
export declare function native(options?: NativeOptions): () => void;
//# sourceMappingURL=native.d.ts.map