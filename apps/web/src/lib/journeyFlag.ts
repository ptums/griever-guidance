/**
 * EXPERIMENT: the focused journey (one step at a time, no side navigation) in place of the section
 * editor. Off by default: with it off the app is unchanged. Only read with CMS_ENABLED on.
 * On its own module so specs that mock features.ts do not need to know about it. Re-exported from features.ts.
 */
export const JOURNEY_ENABLED = import.meta.env['VITE_FEATURE_JOURNEY'] === 'true';
