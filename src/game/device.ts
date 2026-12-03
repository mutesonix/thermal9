/**
 * Device profile, decided once at load.
 * TOUCH  : primary input is a finger (iPhone, iPad incl. iPadOS "desktop" UA, Android)
 * PHONE  : touch device with a short side under 600 CSS px -> compact HUD + lite renderer
 * TABLET : touch device that is not a phone (iPad) -> full HUD in drawer mode when narrow
 */
const nav = typeof navigator !== 'undefined' ? navigator : ({} as Navigator);
const win = typeof window !== 'undefined' ? window : (undefined as unknown as Window);

const coarse = !!win?.matchMedia?.('(pointer: coarse)').matches;
const iPadOs = /Macintosh/.test(nav.userAgent ?? '') && (nav.maxTouchPoints ?? 0) > 1;
const mobileUa = /iPhone|iPad|iPod|Android|Mobile/i.test(nav.userAgent ?? '');

export const IS_TOUCH = mobileUa || iPadOs || (coarse && (nav.maxTouchPoints ?? 0) > 0);
const shortSide = win ? Math.min(win.screen?.width ?? win.innerWidth, win.screen?.height ?? win.innerHeight) : 1000;
export const IS_PHONE = IS_TOUCH && shortSide < 600;
export const IS_TABLET = IS_TOUCH && !IS_PHONE;
/** Lighter renderer: no MSAA, capped pixel ratio, skips the heaviest optional GLB packs */
export const LITE_RENDER = IS_TOUCH;
// lets CSS outside the game shell (menus, modals) target touch devices only
if (IS_TOUCH && typeof document !== 'undefined') document.documentElement.classList.add('is-touch');
