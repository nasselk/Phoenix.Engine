/** A language's text: any part of the base text, every piece optional. What it leaves out shows in the base language. */
export type Translation<T> = {
    [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? Translation<T[K]> : T[K];
};
/** A language a player can pick: its locale, and its name in itself. */
export type Language = {
    readonly value: string;
    readonly name: string;
};
/**
 * A game's text in several languages: `base` built in, the others loaded only when a player picks one, each
 * filled in from `base` wherever it leaves something out.
 */
export declare class Languages<T extends object> {
    readonly base: T;
    private readonly others;
    readonly baseLocale: string;
    /** Every language a player can pick, the base first, each named in itself. */
    readonly locales: readonly Language[];
    private readonly loaded;
    /**
     * @param base The text built into the game, which every other language falls back to.
     * @param others Each other language by its locale (`fr-FR`), loaded on demand: what `import.meta.glob` gives, keyed by locale.
     * @param baseLocale The locale `base` is written in.
     */
    constructor(base: T, others: Readonly<Record<string, () => Promise<Translation<T>>>>, baseLocale?: string);
    /** A locale's name in its own language: the language alone, or with its country when two locales share the language. */
    private nameOf;
    /**
     * The text for a locale: its own language, else another of the same language (`fr-CA` → `fr-FR`), else `base`,
     * filled in from `base`. Each language is loaded once; `base` itself when it cannot be.
     */
    load(locale: string): Promise<T>;
}
//# sourceMappingURL=languages.d.ts.map