/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The LoopLab wordmark (brand/looplab-logo.svg): every letter a circle, a straight line or both, at one stroke.
   The two o's are instrument bubbles joined by a dashed signal line. Letters take the text colour; the second o
   and the signal line take --brand, so the mark follows the light and dark themes. index.html carries the same
   markup in the title bar, because it is drawn before any script runs. */
export const LOGO = `<svg class="logo" viewBox="0 16 454 112" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="10"><path d="M5 16V95H45"/><circle cx="85" cy="72" r="23"/><circle class="la" cx="165" cy="72" r="23"/><path class="la" d="M117 72H133" stroke-width="5" stroke-dasharray="6 4"/><circle cx="233" cy="72" r="23"/><path d="M210 44V128"/><path d="M278 16V95H318"/><circle cx="358" cy="72" r="23"/><path d="M381 44V100"/><path d="M403 16V100"/><circle cx="426" cy="72" r="23"/></g></svg>`;
/** The wordmark as an image with the name for screen readers. */
export const brand = () => `<span class="brand" role="img" aria-label="LoopLab">${LOGO}</span>`;
