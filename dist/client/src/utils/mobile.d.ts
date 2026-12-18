export type DeviceType = {
    readonly mobile: boolean;
    readonly tablet: boolean;
    readonly any: boolean;
};
/**
 * Whether this is a phone or a tablet. The user agent names most of them; iPads on iPadOS 13 and
 * later say "Macintosh", and other touch devices (an Android tablet asking for desktop sites, a
 * Windows tablet) name nothing, so a touch screen whose main pointer is a finger counts too, as a
 * tablet when its smallest side is TABLET_MIN_SIDE or more.
 */
export declare function isMobileDevice(): DeviceType;
//# sourceMappingURL=mobile.d.ts.map