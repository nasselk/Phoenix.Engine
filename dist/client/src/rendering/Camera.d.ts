import { PerspectiveCamera, Vector3 } from "three";
import { type Vector3Structure } from "../../../shared";
export type CameraTarget = {
    readonly x: number;
    readonly y: number;
    readonly z: number;
};
export type CameraOptions = Partial<{
    /** The vertical field of view the game is designed for, in degrees. */
    readonly fov: number;
    /**
     * The narrowest the horizontal field of view may get, in degrees: on a screen narrower than that
     * allows, as a phone held upright, the view widens rather than cutting the sides off. 0 turns it off.
     */
    readonly minHorizontalFov: number;
    readonly near: number;
    readonly far: number;
    readonly yaw: number;
    /** Radians above the anchor: positive looks down on it, `Math.PI / 2` straight down. */
    readonly pitch: number;
    readonly distance: number;
    readonly minPitch: number;
    readonly maxPitch: number;
    readonly minDistance: number;
    readonly maxDistance: number;
    /** What a drag, `turn` and `tilt` turn it around: its anchor, or its own eye, looking around in place. With a target, always the anchor. */
    readonly turnsAbout: "anchor" | "eye";
    /** What the wheel and a pinch change: how far it is from its anchor, or its lens. */
    readonly zoomMode: "distance" | "lens";
    readonly minZoom: number;
    readonly maxZoom: number;
    /** Radians turned per pixel a mouse drags. */
    readonly rotateSpeed: number;
    /** How much faster a finger dragging turns it than a mouse dragging as far. */
    readonly touchRotateScale: number;
    /** How fast `turn` at 1 goes round, in radians per second. */
    readonly turnSpeed: number;
    /** How fast `tilt` at 1 tilts, in radians per second. */
    readonly tiltSpeed: number;
    readonly zoomSpeed: number;
    /** How much of a pinch counts: 1 zooms exactly as far as the fingers moved apart. */
    readonly pinchSpeed: number;
    /** Units it slides per pixel dragged while panning. */
    readonly panSpeed: number;
    /** Units per second it flies at. */
    readonly flySpeed: number;
    /** How many times faster it flies while `flyBoost` is set. */
    readonly boost: number;
    /** Whether a drag turns it. */
    readonly dragging: boolean;
    /** Whether the wheel and a pinch zoom it. */
    readonly zooming: boolean;
    /** Whether `panButton`, or two fingers, slide it. */
    readonly panning: boolean;
    /** Mouse button that turns it while held. 0 is the left one, 2 the right one. */
    readonly turnButton: number;
    /** Mouse button that slides it while held, when `panning`. */
    readonly panButton: number;
}>;
/**
 * The one camera: it turns around an anchor, from a yaw, a pitch and a distance. With a `target` the
 * anchor follows it, as the game's camera follows the player; without one the anchor is its own, and
 * flying and panning move it, as the editor's does. A mouse and fingers both drive it: a held button
 * or one finger turns it, the wheel or a pinch zooms it, another button or two fingers slide it.
 *
 * It reads no keys: a game sets `turn`, `tilt`, `flyForward`, `flyRight` and `flyBoost` from its actions.
 */
export declare class Camera extends PerspectiveCamera {
    /** What the anchor follows: assign an entity's position. Read, never written. */
    target?: CameraTarget;
    /** The point it turns around, which is the camera's own: it copies `target` every frame, and flying and panning move it without one. */
    readonly anchor: Vector3;
    yaw: number;
    pitch: number;
    distance: number;
    minPitch: number;
    maxPitch: number;
    minDistance: number;
    maxDistance: number;
    turnsAbout: "anchor" | "eye";
    zoomMode: "distance" | "lens";
    minZoom: number;
    maxZoom: number;
    /** Turns the camera every frame: -1 to the left, 1 to the right, 0 still. Set from keys, a stick, anything. */
    turn: number;
    /** Tilts the camera every frame: 1 looks up, -1 looks down, 0 still. */
    tilt: number;
    /** Flies the anchor every frame along where it looks: 1 forward, -1 back. Only without a target. */
    flyForward: number;
    /** Flies the anchor every frame sideways: 1 right, -1 left. Only without a target. */
    flyRight: number;
    /** Flies `boost` times faster while set. */
    flyBoost: boolean;
    rotateSpeed: number;
    touchRotateScale: number;
    turnSpeed: number;
    tiltSpeed: number;
    zoomSpeed: number;
    pinchSpeed: number;
    panSpeed: number;
    flySpeed: number;
    boost: number;
    dragging: boolean;
    zooming: boolean;
    panning: boolean;
    turnButton: number;
    panButton: number;
    /** What it listens on, and what it lets go of on `destroy`. */
    private element?;
    private verticalFovDegrees;
    private minHorizontalFovDegrees;
    private turnHeld;
    private panHeld;
    private readonly touches;
    /** How far apart two fingers were last time, so a pinch is a ratio rather than a distance. */
    private spread;
    /** Where the middle of two fingers was last time, which a two-finger slide is measured against. */
    private readonly middle;
    /** A `lookFrom` swing in progress: from which yaw and pitch to which, over how long, and how far along. */
    private readonly swing;
    private readonly onMouseDown;
    private readonly onMouseUp;
    private readonly onPointerDown;
    private readonly onPointerMove;
    private readonly onPointerUp;
    private readonly onWheel;
    constructor(options?: CameraOptions);
    /** Whether a held button or a finger is turning it right now. */
    get isOrbiting(): boolean;
    /**
     * Match a canvas of that shape: the vertical field of view the game asked for, widened when the
     * screen is too narrow to show `minHorizontalFov` across. What the renderer calls on every resize.
     */
    fit(aspect?: number): this;
    /** The vertical field of view the game is designed for, in degrees; the one shown unless the screen is too narrow. */
    get verticalFov(): number;
    set verticalFov(degrees: number);
    /** The narrowest the horizontal field of view may get, in degrees. 0 turns it off. */
    get minHorizontalFov(): number;
    set minHorizontalFov(degrees: number);
    /** Turn around the anchor by so many radians, within its pitch limits. Positive pitch looks further down. */
    rotate(yaw: number, pitch: number): this;
    /** `rotate`, and stop a `lookFrom` swing. */
    orbit(yaw: number, pitch: number): this;
    /** Swing round its anchor, over so many seconds, to look from that side, the shortest way round, within its pitch limits: `(0, 1, 0)` from above. 0 seconds is at once. */
    lookFrom(direction: Vector3Structure, seconds?: number): this;
    /** Zoom by `exp(amount)`: further from the anchor, or a wider lens. Negative comes closer. */
    zoomBy(amount: number): this;
    /** Zoom by how much wider or narrower two fingers got: 2 is twice as close, 0.5 twice as far. */
    pinchBy(ratio: number): this;
    /** Lens zoom, within minZoom and maxZoom. */
    setZoom(zoom: number): this;
    /**
     * Start from what that camera shows: its place, its facing (within this one's pitch limits) and its
     * lens, with no lens zoom and no swing. The anchor goes `distance` ahead.
     */
    startFrom(camera: PerspectiveCamera): this;
    connect(element?: HTMLElement | Window): this;
    destroy(): this;
    /** @param deltaTime Seconds since the last frame, which is how far it turns, flies and swings. */
    update(deltaTime?: number): this;
    /** Turn by so many radians around what `turnsAbout` names: the anchor, or its own eye, which then stays put while the anchor swings round it. */
    private look;
    /** A drag of so many pixels turns it, divided by the lens zoom so the picture moves with the pointer. Stops a swing. */
    private drag;
    /** A drag of so many pixels slides the anchor across the view, the picture following the pointer, without turning. Not while following a target. */
    private pan;
    /** Put it `distance` from its anchor along its yaw and pitch, looking at the anchor. */
    private place;
    /** From the anchor to the camera, `distance` long. */
    private offset;
    /** Where it looks, pitch included, so flying forward while looking up climbs. */
    private facing;
    private screenRight;
    /** Up on screen. */
    private screenUp;
    /** After a finger goes down or up: the spread and middle a pinch and a slide are measured from. */
    private measureFingers;
    /** The distance between two fingers, and 0 whenever there are not exactly two. */
    private apart;
    private center;
}
/** Smoothstep: a swing that starts and ends gently. */
export declare function ease(progress: number): number;
//# sourceMappingURL=Camera.d.ts.map