import { EventEmitter } from "../../../shared/utils/EventEmitter";
import type { AssetManager } from "../assets/AssetManager";
import { SoundBuilder } from "./lib/SoundBuilder";
type AudioSystemEvents = {
    init: [];
    play: [id: string, soundId: number];
    pause: [id: string, soundId: number];
    stop: [id: string, soundId: number];
    mute: [isMuted: boolean];
    volume: [level: number];
    destroy: [];
};
export declare enum AudioSystemState {
    NULL = 0,
    INITIALIZING = 1,
    INITIALIZED = 2,
    DESTROYED = 3
}
export type AudioSystemOptions = {
    /** From 0 to 1. Defaults to 1. */
    readonly globalVolume?: number;
    /** Whether it starts muted. Off by default. */
    readonly muteInitial?: boolean;
};
/**
 * Plays sounds, and holds the volume, the mute and the audio context. Sounds are loaded through
 * the asset manager, as the `sound` kind, and played by the id they were loaded under:
 *
 *   await engine.assets.load("sound", "jump", "/sounds/jump.webm");
 *   engine.audio.play("jump");
 */
export declare class AudioSystem extends EventEmitter<AudioSystemEvents> {
    private readonly assets;
    private readonly options;
    /** The current state of the rendering system. */
    initialized: AudioSystemState;
    /** Synthesises sounds in code and keeps them in the asset cache, to play like loaded ones. */
    readonly soundBuilder: SoundBuilder;
    constructor(assets: AssetManager, options?: AudioSystemOptions);
    /** iOS suspends the audio context when the page goes to the background or a call comes in, and lets it resume only inside a gesture: every one resumes it, not just the first. */
    private readonly wake;
    init(): Promise<void>;
    /**
     * Plays a previously loaded sound.
     *
     * @param id The unique identifier of the sound.
     * @param spriteId Optional sprite identifier if playing a specific audio sprite.
     * @returns The specific playback ID of the sound, or undefined if the sound wasn't found.
     * @throws Error if the audio system is not initialized.
     */
    play(id: string, spriteId?: string): number | undefined;
    /**
     * Pauses a currently playing sound. If no ID is provided, pauses all sounds.
     *
     * @param id The unique identifier of the sound.
     * @param playbackId Optional specific playback ID to pause.
     */
    pause(id?: string, playbackId?: number): void;
    /**
     * Stops a currently playing sound entirely. If no ID is provided, stops all sounds.
     *
     * @param id The unique identifier of the sound.
     * @param playbackId Optional specific playback ID to stop.
     */
    stop(id?: string, playbackId?: number): void;
    destroy(): Promise<void>;
    /**
     * Sets the global master volume for all sounds.
     *
     * @param value A number from 0.0 to 1.0.
     */
    set volume(value: number);
    /**
     * Gets the current global master volume.
     */
    get volume(): number;
    /**
     * Mutes or unmutes all sounds globally.
     */
    set muted(value: boolean);
    /**
     * Checks if the global audio is currently muted.
     */
    get muted(): boolean;
    private assertInitialized;
}
export {};
//# sourceMappingURL=AudioSystem.d.ts.map