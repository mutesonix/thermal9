/**
 * Credits, claims and copyright shown on the title card (src/components/IntroSequence.tsx).
 * Edit here; nothing else needs to change.
 */
export const CREDITS = {
  title: 'THERMAL 9',
  /** shown small under the logo */
  createdBy: 'Created by Tawan',
  studio: 'Sunn Studio',
  /** studio logo shown beside the credit (public path); empty = text only */
  studioLogo: '/brand/sunn-logo.svg' as string,
  year: 2026,
  /** short legal / content claims, one line each */
  claims: [
    'This is a work of fiction. Characters, units and events are fictional; real Bangkok locations are used fictitiously.',
    'Not affiliated with or endorsed by any military, government or agency.',
    'Intro imagery and story photos made with generative AI.',
    // required by the MiSans font licence: keep while the game ships MiSans Thai
    'Thai text set in the MiSans font by Xiaomi.',
  ],
};

export const copyrightLine = () => `© ${CREDITS.year} ${CREDITS.studio}. All rights reserved.`;

/** test stage players see (welcome screen, sign-in page): change it here only */
export const TEST_STAGE = 'Alpha Test';
