import { SettingsStorage } from "phoenix.engine/client";
/**
 * A game's settings as one reactive object: `defaults` with what storage holds under `key` merged over them,
 * written back whenever any of them changes (only what differs from the defaults; see `SettingsStorage`).
 * Call it once, at the top of a module.
 */
export function createSettings(key, defaults) {
    const store = new SettingsStorage(key, defaults);
    const values = $state(store.load());
    const stop = $effect.root(() => {
        $effect(() => store.save(values));
    });
    return {
        values,
        defaults: store.defaults,
        reset: () => store.reset(values),
        stored: (path) => store.stored(path),
        stop,
    };
}
//# sourceMappingURL=settings.svelte.js.map