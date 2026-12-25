import type { ReactNode, Ref } from 'react';
import { IS_TOUCH } from '../game/device';

/**
 * The one button that moves a lesson or a dialogue on: large, amber, with an arrow and its key.
 * `ready={false}` draws it as an outline (the line is still being typed out).
 */
export function NextButton({
  children,
  onClick,
  hotkey,
  ready = true,
  arrow = true,
  className = '',
  ref,
}: {
  children: ReactNode;
  onClick: () => void;
  /** shown on the button, never on touch; the screen that owns the button listens for it */
  hotkey?: string;
  ready?: boolean;
  arrow?: boolean;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button ref={ref} type="button" data-feel="go" data-ready={ready} className={`next-btn ${ready ? 'aaa-btn-amber' : ''} ${className}`} onClick={onClick}>
      <span>{children}</span>
      {arrow && (
        <svg viewBox="0 0 20 16" width="20" height="16" aria-hidden>
          <path d="M2 2L8 8L2 14M10 2L16 8L10 14" fill="none" stroke="currentColor" strokeWidth="2.6" />
        </svg>
      )}
      {hotkey && !IS_TOUCH && <kbd className="aaa-keycap">{hotkey}</kbd>}
    </button>
  );
}
