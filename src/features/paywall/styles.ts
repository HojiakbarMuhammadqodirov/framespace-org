/**
 * Paywall styles. Token-only (src/design/tokens.css): the same paper, clay and
 * accent-ink as the rest of the app, the double-bezel tray, hairlines and the
 * warm diffused shadows. Upright type only — no italic anywhere.
 */
export const PAYWALL_CSS = `
.fsp-scrim {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: color-mix(in srgb, var(--clay-900) 38%, transparent);
  backdrop-filter: blur(6px) saturate(0.9);
  -webkit-backdrop-filter: blur(6px) saturate(0.9);
}
.fsp-dialog {
  position: fixed;
  z-index: 91;
  left: 0;
  right: 0;
  bottom: 0;
  max-height: min(92dvh, 46rem);
  display: flex;
  flex-direction: column;
  background: var(--bg-sunken);
  border: 1px solid var(--hairline);
  border-bottom: 0;
  border-radius: 1.75rem 1.75rem 0 0;
  padding: var(--s2) var(--s2) 0;
  box-shadow: var(--shadow-float);
  outline: none;
}
@media (min-width: 720px) {
  .fsp-dialog {
    left: 50%;
    right: auto;
    bottom: auto;
    top: 50%;
    width: min(31rem, calc(100vw - 2 * var(--gutter)));
    border-bottom: 1px solid var(--hairline);
    border-radius: 2rem;
    padding: var(--s2);
  }
}
.fsp-dialog__core {
  position: relative;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: var(--bg-raised);
  border-radius: calc(1.75rem - var(--s2)) calc(1.75rem - var(--s2)) 0 0;
  box-shadow: var(--inset-hi);
  padding: var(--s8) var(--s6) calc(var(--s8) + env(safe-area-inset-bottom, 0px));
}
@media (min-width: 720px) {
  .fsp-dialog__core { border-radius: calc(2rem - var(--s2)); padding: var(--s10) var(--s8) var(--s8); }
}
:root[data-theme='dark'] .fsp-dialog__core { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06); }
.fsp-grip {
  width: 36px;
  height: 4px;
  border-radius: 999px;
  background: var(--border-strong);
  margin: 0 auto var(--s2);
}
@media (min-width: 720px) { .fsp-grip { display: none; } }
.fsp-close {
  position: absolute;
  top: var(--s4);
  right: var(--s4);
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 1px solid var(--hairline);
  background: var(--bg-sunken);
  color: var(--text-strong);
  cursor: pointer;
  transition: background-color var(--d-fast) var(--ease), transform var(--d-fast) var(--ease);
}
.fsp-close:hover { background: var(--bg-hover); }
.fsp-close:active { transform: scale(0.96); }
.fsp-close:focus-visible, .fsp-link:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }

.fsp-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: var(--s2);
  border-radius: 999px;
  padding: 6px var(--s4);
  border: 1px solid var(--hairline);
  background: var(--bg-sunken);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.fsp-eyebrow__dot { width: 6px; height: 6px; border-radius: 999px; background: var(--accent); }
.fsp-title {
  margin-top: var(--s5);
  font-family: var(--font-display);
  font-weight: var(--fw-display);
  font-size: var(--step-3);
  line-height: var(--lh-tight);
  letter-spacing: var(--tracking-display);
  color: var(--text-strong);
  max-width: 18ch;
  text-wrap: balance;
}
.fsp-lead {
  margin-top: var(--s3);
  color: var(--text-muted);
  font-size: var(--step-0);
  line-height: var(--lh-body);
  max-width: 40ch;
}

.fsp-plan {
  margin-top: var(--s6);
  border: 1px solid var(--hairline);
  border-radius: 1.25rem;
  background: var(--bg-sunken);
  padding: var(--s5);
}
.fsp-plan__head { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--s4); flex-wrap: wrap; }
.fsp-plan__name {
  font-family: var(--font-display);
  font-size: var(--step-2);
  line-height: 1;
  color: var(--text-strong);
}
.fsp-price { display: flex; align-items: baseline; gap: var(--s1); color: var(--text-strong); }
.fsp-price__amount {
  font-family: var(--font-display);
  font-size: var(--step-3);
  line-height: 1;
  font-variant-numeric: lining-nums tabular-nums;
}
.fsp-price__per { font-size: var(--step--1); color: var(--text-muted); }
.fsp-approx {
  margin-top: var(--s1);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.fsp-label {
  display: block;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.fsp-list { list-style: none; margin: var(--s4) 0 0; padding: 0; display: grid; gap: var(--s3); }
.fsp-list__item { display: grid; grid-template-columns: 20px minmax(0, 1fr); gap: var(--s3); align-items: start; }
.fsp-list__mark {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  margin-top: 1px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ok) 14%, transparent);
  color: var(--ok);
}
.fsp-list__item--focus .fsp-list__mark { background: var(--accent-ink); color: var(--on-accent); }
.fsp-list__item--off { color: var(--text-faint); }
.fsp-list__item--off .fsp-list__mark { background: transparent; color: var(--text-faint); }
.fsp-list__name { color: var(--text-strong); font-weight: 600; font-size: var(--step--1); }
.fsp-list__item--off .fsp-list__name { color: var(--text-muted); font-weight: 500; }
.fsp-list__body { display: block; color: var(--text-muted); font-size: var(--step--1); line-height: 1.5; }

.fsp-actions { margin-top: var(--s6); display: grid; gap: var(--s3); }
.fsp-actions__row { display: flex; gap: var(--s4); justify-content: space-between; flex-wrap: wrap; align-items: center; }
.fsp-link {
  background: none;
  border: 0;
  padding: var(--s2) 0;
  font: inherit;
  font-size: var(--step--1);
  font-weight: 600;
  color: var(--text-strong);
  text-decoration: underline;
  text-decoration-color: var(--border-strong);
  text-underline-offset: 4px;
  cursor: pointer;
}
.fsp-link:hover { text-decoration-color: currentColor; }
.fsp-note {
  margin-top: var(--s5);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.7;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}
.fsp-alert {
  margin-top: var(--s4);
  padding: var(--s3) var(--s4);
  border-radius: var(--radius-lg);
  border: 1px solid color-mix(in srgb, var(--err) 30%, transparent);
  background: color-mix(in srgb, var(--err) 7%, transparent);
  color: var(--err);
  font-size: var(--step--1);
}
.fsp-success {
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ok) 14%, transparent);
  color: var(--ok);
}

/* ---- inline locked card (<Paywall>) ------------------------------- */
.fsp-gate {
  background: var(--bg-sunken);
  border: 1px solid var(--hairline);
  border-radius: 1.75rem;
  padding: var(--s2);
}
.fsp-gate__core {
  background: var(--bg-raised);
  border-radius: calc(1.75rem - var(--s2));
  box-shadow: var(--inset-hi);
  padding: var(--s6);
  display: grid;
  gap: var(--s4);
  justify-items: start;
}
:root[data-theme='dark'] .fsp-gate__core { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06); }
.fsp-gate__lock {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 999px;
  border: 1px solid var(--hairline);
  background: var(--bg-sunken);
  color: var(--accent-ink);
}
.fsp-gate__name {
  font-family: var(--font-display);
  font-size: var(--step-2);
  line-height: var(--lh-tight);
  color: var(--text-strong);
}
.fsp-gate__body { color: var(--text-muted); font-size: var(--step--1); max-width: 36ch; }
.fsp-gate__from {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.fsp-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--s2);
  min-height: 36px;
  padding: 0 var(--s4);
  border-radius: 999px;
  border: 1px solid var(--hairline);
  background: var(--bg-sunken);
  color: var(--text-strong);
  font: inherit;
  font-size: var(--step--1);
  font-weight: 600;
  cursor: pointer;
}
.fsp-pill-btn:hover { background: var(--bg-hover); }
.fsp-pill-btn:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
.fsp-pill-btn svg { color: var(--accent-ink); }

/* ---- /app/upgrade ------------------------------------------------- */
.fsp-grid { display: grid; gap: var(--s5); margin-top: var(--s10); }
@media (min-width: 900px) { .fsp-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: stretch; } }
.fsp-card { display: flex; flex-direction: column; height: 100%; }
.fsp-card .fsd-core { display: flex; flex-direction: column; flex: 1; }
.fsp-card--featured .fsd-bezel, .fsp-card--featured.fsd-bezel { border-color: color-mix(in srgb, var(--accent) 45%, var(--hairline)); }
.fsp-card__top { display: flex; justify-content: space-between; align-items: center; gap: var(--s3); min-height: 26px; }
.fsp-card__tagline { margin-top: var(--s2); color: var(--text-muted); font-size: var(--step--1); }
.fsp-card__price { margin-top: var(--s6); }
.fsp-card__renders {
  margin-top: var(--s4);
  padding-block: var(--s3);
  border-block: 1px solid var(--hairline);
  font-size: var(--step--1);
  font-weight: 600;
  color: var(--text-strong);
}
.fsp-card__foot { margin-top: auto; padding-top: var(--s6); }
.fsp-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--s2);
  border-radius: 999px;
  padding: 4px var(--s3);
  border: 1px solid var(--hairline);
  background: var(--bg-sunken);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-muted);
  white-space: nowrap;
}
.fsp-badge--accent { background: var(--accent-ink); border-color: transparent; color: var(--on-accent); }
.fsp-notice {
  margin-top: var(--s8);
  padding: var(--s4) var(--s5);
  border-radius: 1.25rem;
  border: 1px solid var(--hairline);
  background: var(--bg-sunken);
  color: var(--text-strong);
  font-size: var(--step--1);
}
.fsp-store { margin-top: var(--s12); }
.fsp-store__grid { display: grid; gap: var(--s8); }
@media (min-width: 900px) { .fsp-store__grid { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); align-items: center; } }
.fsp-store .fsp-title { color: inherit; max-width: 20ch; }
.fsp-store .fsp-lead, .fsp-store .fsp-label, .fsp-store .fsp-price__per { color: color-mix(in srgb, var(--text-inverse) 72%, transparent); }
.fsp-store .fsp-price { color: inherit; }
.fsp-store .fsp-list__name { color: inherit; }
.fsp-store .fsp-list__body { color: color-mix(in srgb, var(--text-inverse) 66%, transparent); }
.fsp-store .fsp-list__mark { background: color-mix(in srgb, var(--text-inverse) 14%, transparent); color: inherit; }
.fsp-fine {
  margin-top: var(--s10);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.7;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  max-width: 62ch;
}
`
