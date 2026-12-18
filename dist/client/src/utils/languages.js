import { warn } from "../../../shared/utils/logger";
import { deepMerge } from "../../../shared/utils/utils";
function languageOf(locale) {
    return locale.split("-")[0];
}
/**
 * A game's text in several languages: `base` built in, the others loaded only when a player picks one, each
 * filled in from `base` wherever it leaves something out.
 */
export class Languages {
    /**
     * @param base The text built into the game, which every other language falls back to.
     * @param others Each other language by its locale (`fr-FR`), loaded on demand: what `import.meta.glob` gives, keyed by locale.
     * @param baseLocale The locale `base` is written in.
     */
    constructor(base, others, baseLocale = "en-US") {
        this.base = base;
        this.others = others;
        this.baseLocale = baseLocale;
        this.loaded = new Map();
        const all = [baseLocale, ...Object.keys(others)];
        this.locales = all.map((locale) => ({ value: locale, name: this.nameOf(locale, all) }));
    }
    /** A locale's name in its own language: the language alone, or with its country when two locales share the language. */
    nameOf(locale, all) {
        const shared = all.filter((other) => languageOf(other) === languageOf(locale)).length > 1;
        const name = new Intl.DisplayNames([locale], { type: "language" }).of(shared ? locale : languageOf(locale)) ?? locale;
        return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
    }
    /**
     * The text for a locale: its own language, else another of the same language (`fr-CA` → `fr-FR`), else `base`,
     * filled in from `base`. Each language is loaded once; `base` itself when it cannot be.
     */
    async load(locale) {
        const match = locale in this.others ? locale : Object.keys(this.others).find((other) => languageOf(other) === languageOf(locale));
        if (match === undefined) {
            return this.base;
        }
        const cached = this.loaded.get(match);
        if (cached !== undefined) {
            return cached;
        }
        try {
            const text = deepMerge(structuredClone(this.base), (await this.others[match]()));
            this.loaded.set(match, text);
            return text;
        }
        catch (err) {
            warn("Languages", `Showing ${this.baseLocale}: could not load ${match}`, err);
            return this.base;
        }
    }
}
//# sourceMappingURL=languages.js.map