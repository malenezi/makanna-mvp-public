'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { InlineAlert } from '@makanna/ui';

const WARN_SECONDS = 120;
const REPORT_EVERY_MS = 60_000;

/**
 * Client half of the idle timeout (C1.3, SH-07): user input is reported at most once a minute; two
 * minutes before the end a warning offers to continue; at the end the page moves to «انتهت جلستك».
 * The server enforces the timeout on its own (middleware), so this only keeps the user informed.
 */
export function IdleWatcher({
  locale,
  title,
  body,
  stay,
}: {
  locale: string;
  title: string;
  body: (time: string) => string;
  stay: string;
}): ReactNode {
  const [remaining, setRemaining] = useState<number | null>(null);
  const deadline = useRef<number>(0);
  const lastReport = useRef<number>(0);
  const pendingActivity = useRef(false);

  useEffect(() => {
    let stopped = false;
    const sync = (r: Response) =>
      r.ok
        ? r.json().then((b: { remaining: number }) => {
            deadline.current = Date.now() + b.remaining * 1000;
          })
        : expire();
    const expire = () => {
      if (!stopped) window.location.assign(`/${locale}/session-expired`);
    };
    const report = () => {
      lastReport.current = Date.now();
      pendingActivity.current = false;
      return fetch('/api/auth/activity', { method: 'POST', credentials: 'same-origin' })
        .then(sync)
        .catch(() => undefined);
    };
    fetch('/api/auth/activity', { credentials: 'same-origin' })
      .then(sync)
      .catch(() => undefined);
    const onInput = () => {
      pendingActivity.current = true;
    };
    const events = ['keydown', 'pointerdown', 'scroll', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, onInput, { passive: true }));
    const tick = window.setInterval(() => {
      const secondsLeft = Math.round((deadline.current - Date.now()) / 1000);
      if (deadline.current && secondsLeft <= 0) {
        // Ask the server before leaving: another tab may have kept the session alive.
        fetch('/api/auth/activity', { credentials: 'same-origin' })
          .then(sync)
          .catch(() => undefined);
        return;
      }
      if (
        pendingActivity.current &&
        Date.now() - lastReport.current > REPORT_EVERY_MS &&
        secondsLeft > WARN_SECONDS
      ) {
        void report();
      }
      setRemaining(deadline.current && secondsLeft <= WARN_SECONDS ? secondsLeft : null);
    }, 1000);
    return () => {
      stopped = true;
      window.clearInterval(tick);
      events.forEach((e) => window.removeEventListener(e, onInput));
    };
  }, [locale]);

  if (remaining === null) return null;
  const mm = String(Math.floor(Math.max(0, remaining) / 60)).padStart(2, '0');
  const ss = String(Math.max(0, remaining) % 60).padStart(2, '0');
  return (
    <div className="mk-idle" role="alertdialog" aria-live="assertive" aria-label={title}>
      <InlineAlert
        tone="warning"
        title={title}
        action={
          <button
            type="button"
            className="mk-btn mk-btn--primary"
            onClick={() => {
              void fetch('/api/auth/activity', { method: 'POST', credentials: 'same-origin' }).then(
                async (r) => {
                  if (!r.ok) return window.location.assign(`/${locale}/session-expired`);
                  const b = (await r.json()) as { remaining: number };
                  deadline.current = Date.now() + b.remaining * 1000;
                  lastReport.current = Date.now();
                  setRemaining(null);
                },
              );
            }}
          >
            {stay}
          </button>
        }
      >
        {body(`⁦${mm}:${ss}⁩`)}
      </InlineAlert>
    </div>
  );
}
