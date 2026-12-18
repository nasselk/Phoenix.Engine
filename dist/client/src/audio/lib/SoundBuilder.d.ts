import type { Howl } from "howler";
import type { AssetCache } from "../../assets/AssetCache";
/** Adds nodes to the sound being built, all ending in `output`, timed in seconds from its start. */
export type SoundLayer = (context: OfflineAudioContext, output: AudioNode) => void;
/** The samples a WAV file holds, as an `AudioBuffer` has them. */
export interface PCMSource {
    readonly sampleRate: number;
    readonly numberOfChannels: number;
    readonly length: number;
    getChannelData(channel: number): Float32Array;
}
/** A 16-bit PCM WAV file of these samples, channels interleaved. */
export declare function encodeWav(source: PCMSource): ArrayBuffer;
/**
 * Synthesises sounds in code — oscillators, sweeps, filtered noise — so a game has feedback before it
 * has recorded audio. Layers are added one after the other, then `save` renders them once into a
 * sound that plays like a loaded one, under the master volume and mute:
 *
 *   await engine.audio.soundBuilder.tone("triangle", [520, 780, 1170], 0.07).save("pickup");
 *   engine.audio.play("pickup");
 */
export declare class SoundBuilder {
    private readonly cache;
    private readonly loader;
    private readonly sampleRate;
    private layers;
    private end;
    constructor(cache: AssetCache, sampleRate?: number);
    /** The length of the sound so far, in seconds. */
    get duration(): number;
    /** Any nodes, for what the other layers cannot make. The sound lasts at least until `end`. */
    layer(end: number, build: SoundLayer): this;
    /** Notes one after the other, each `step` seconds long, in one quick attack and a decay. */
    tone(type: OscillatorType, notes: readonly number[], step: number, volume?: number, start?: number): this;
    /** A pitch rising from `low` to `high` and back, `repeat` times, each `period` seconds long: a siren. */
    sweep(type: OscillatorType, low: number, high: number, period: number, repeat?: number, volume?: number, start?: number): this;
    /** White noise through a low-pass filter closing from `from` to `to` Hz, fading out: water, wind, impacts. */
    noise(duration: number, from?: number, to?: number, volume?: number, start?: number): this;
    /** Render the layers into samples, and start a new sound. */
    render(): Promise<AudioBuffer>;
    /** Render the layers into a sound, kept in the cache as a `sound` under `name` when there is one. */
    save(name?: string): Promise<Howl>;
    /** Render the layers and download them as a WAV file, to keep a sound that came out right. */
    download(name: string): Promise<void>;
    /** Drop the layers added so far. */
    clear(): this;
}
//# sourceMappingURL=SoundBuilder.d.ts.map