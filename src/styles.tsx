// The animated countdown styles: Ring, Trip line and Flip clock. Each takes
// the same facts and draws them its own way; stage colours carry urgency.

import React from 'react';
import {
  pad2,
  remaining,
  ringFraction,
  roundUpToMinute,
  stageOf,
  tripPosition,
  TRIP_LEAVE_AT,
  type Remaining,
  type Stage,
} from './countdown';

export type CountdownStyle = 'ring' | 'trip' | 'flip' | 'digits';

export interface StyleProps {
  frame: React.CSSProperties;
  heading: string;
  event: string | null;
  target: Date;
  start: Date | null;
  now: Date;
  showSeconds: boolean;
  showTarget: boolean;
  showStart: boolean;
  finishedText: string;
  readyMinutes: number;
  goMinutes: number;
  windowMinutes: number;
  unreachable: boolean;
  /** Keep the countdown and its text together in the middle of the card
   *  instead of letting the text take the spare width. */
  centered: boolean;
  formatTime: (d: Date) => string;
}

const STAGE_COLOR: Record<Stage, string> = {
  calm: '#5ab0ff',
  ready: '#ffb020',
  go: '#ff5a5f',
  left: '#ff5a5f',
};

const STAGE_TEXT: Record<Exclude<Stage, 'left'>, string> = {
  calm: 'Plenty of time',
  ready: 'Get ready to go',
  go: 'Shoes on, time to go',
};

const SOFT = 0.62;

/** Keyframes for every style. Only transforms and opacity move, which a
 *  Raspberry Pi's Chromium draws without stalling. */
const CSS = `
.hsc-roll{display:inline-block;animation:hsc-roll .45s cubic-bezier(.2,.8,.2,1)}
@keyframes hsc-roll{from{transform:translateY(-60%);opacity:0}to{transform:none;opacity:1}}
.hsc-urgent .hsc-halo{animation:hsc-halo 1.6s ease-out infinite}
@keyframes hsc-halo{0%{opacity:.55;transform:scale(1)}100%{opacity:0;transform:scale(1.18)}}
.hsc-urgent .hsc-dot{animation:hsc-blink 1s steps(2,start) infinite}
@keyframes hsc-blink{to{visibility:hidden}}
.hsc-flash{position:absolute;inset:0;pointer-events:none;background:#ff5a5f;opacity:0;animation:hsc-flash 1.2s ease-out}
@keyframes hsc-flash{0%{opacity:.45}100%{opacity:0}}
.hsc-car{position:absolute;bottom:6%;left:4%;width:12%;opacity:0;pointer-events:none;animation:hsc-drive 2.4s cubic-bezier(.5,0,.8,.4) forwards}
@keyframes hsc-drive{0%{opacity:1;transform:translateX(0)}70%{opacity:1}100%{opacity:0;transform:translateX(800%)}}
.hsc-flip{animation:hsc-flip .5s ease-in-out}
@keyframes hsc-flip{0%{transform:perspective(6em) rotateX(0)}50%{transform:perspective(6em) rotateX(-80deg);opacity:.6}100%{transform:perspective(6em) rotateX(0)}}
.hsc-move{transition:stroke-dashoffset 1s linear,stroke .8s ease,left 1s linear,width 1s linear,background-color .8s ease,color .8s ease}
@media (prefers-reduced-motion: reduce){.hsc-roll,.hsc-halo,.hsc-dot,.hsc-flash,.hsc-car,.hsc-flip{animation:none!important}.hsc-move{transition:none!important}}
`;

function Keyframes() {
  return <style>{CSS}</style>;
}

/** A key that changes when the countdown reaches the leave time while on
 *  screen, so the flash and the car play once then, and not on a reload. */
function useJustLeft(stage: Stage): number | null {
  const prev = React.useRef<Stage | null>(null);
  const [key, setKey] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (stage === 'left' && prev.current && prev.current !== 'left') setKey(Date.now());
    if (stage !== 'left') setKey(null);
    prev.current = stage;
  }, [stage]);
  return key;
}

/** Digits that roll in when they change: each character is keyed by its
 *  value, so only the ones that changed remount and replay the roll. */
function Rolling({ text }: { text: string }) {
  return (
    <>
      {[...text].map((ch, i) => (
        <span key={`${i}-${ch}`} className="hsc-roll">{ch}</span>
      ))}
    </>
  );
}

function shown(target: Date, now: Date, showSeconds: boolean): Remaining {
  const exact = remaining(target, now);
  return showSeconds ? exact : roundUpToMinute(exact);
}

function Chip({ stage, finishedText }: { stage: Stage; finishedText: string }) {
  const color = STAGE_COLOR[stage];
  return (
    <div
      className="hsc-move"
      style={{
        justifySelf: 'start', alignSelf: 'start', display: 'inline-flex', alignItems: 'center', gap: '0.4em',
        padding: '0.25em 0.7em', borderRadius: 999, fontSize: '0.75em', fontWeight: 700,
        background: `color-mix(in srgb, ${color} 22%, transparent)`, color,
      }}
    >
      <i className="hsc-dot" style={{ width: '0.45em', height: '0.45em', borderRadius: '50%', background: 'currentColor' }} />
      <span>{stage === 'left' ? finishedText : STAGE_TEXT[stage]}</span>
    </div>
  );
}

function Times({ p, align = 'start' }: { p: StyleProps; align?: 'start' | 'center' }) {
  const parts: React.ReactNode[] = [];
  if (p.showTarget) parts.push(<span key="l">Leave <b style={{ fontWeight: 600, opacity: 1 }}>{p.formatTime(p.target)}</b></span>);
  if (p.showStart && p.start) parts.push(<span key="s">Starts <b style={{ fontWeight: 600 }}>{p.formatTime(p.start)}</b></span>);
  if (p.unreachable) parts.push(<span key="u">Not updating</span>);
  if (!parts.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: align === 'center' ? 'center' : 'flex-start', gap: '0.15em 1em', fontSize: '0.75em', opacity: SOFT, whiteSpace: 'nowrap' }}>
      {parts}
    </div>
  );
}

/** The heading pair: the event leads when there is one, with the title above it. */
function Names({ p, size = 1.3, align = 'left', compact = false }: { p: StyleProps; size?: number; align?: 'left' | 'center'; compact?: boolean }) {
  return (
    <div style={{ minWidth: 0, textAlign: align }}>
      {p.event && !compact && <div style={{ fontSize: '0.75em', fontWeight: 600, opacity: SOFT, overflowWrap: 'anywhere' }}>{p.heading}</div>}
      <div style={{ fontSize: `${size}em`, fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.02em', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
        {p.event ?? p.heading}
      </div>
    </div>
  );
}

function Car({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 64 32" style={{ display: 'block', width: '100%' }} aria-hidden="true">
      <path d="M6 22v-6l6-8h26l10 8h8a4 4 0 0 1 4 4v2z" fill={color} />
      <path d="M15 10h9v6H11zM27 10h9l7 6H27z" fill="#0b0d10" opacity=".45" />
      <circle cx="17" cy="24" r="5" fill="#0b0d10" stroke={color} strokeWidth="2" />
      <circle cx="46" cy="24" r="5" fill="#0b0d10" stroke={color} strokeWidth="2" />
    </svg>
  );
}

function LeaveMoment({ stage }: { stage: Stage }) {
  const key = useJustLeft(stage);
  if (key === null) return null;
  return (
    <React.Fragment key={key}>
      <div className="hsc-flash" />
      <div className="hsc-car"><Car color="#ff5a5f" /></div>
    </React.Fragment>
  );
}

// ── Ring ────────────────────────────────────────────────────────────────

const R = 52;
const CIRC = 2 * Math.PI * R;

function ringCenter(left: Remaining, stage: Stage, showSeconds: boolean) {
  if (stage === 'left') return { big: 'Go!', unit: '', sub: '' };
  if (left.days > 0) return { big: String(left.days), unit: left.days === 1 ? 'day' : 'days', sub: `${left.hours} hr` };
  if (left.hours > 0) return { big: `${left.hours}:${pad2(left.minutes)}`, unit: 'hours', sub: '' };
  if (left.minutes > 0) {
    return { big: String(left.minutes), unit: left.minutes === 1 ? 'minute' : 'minutes', sub: showSeconds ? `${pad2(left.seconds)} sec` : '' };
  }
  return { big: String(left.seconds), unit: 'seconds', sub: '' };
}

export function RingCard(p: StyleProps) {
  const msLeft = p.target.getTime() - p.now.getTime();
  const stage = stageOf(msLeft, p.readyMinutes, p.goMinutes);
  const color = STAGE_COLOR[stage];
  const center = ringCenter(shown(p.target, p.now, p.showSeconds), stage, p.showSeconds);
  const offset = CIRC * (1 - ringFraction(msLeft, p.windowMinutes));

  return (
    <div
      className={stage === 'go' || stage === 'left' ? 'hsc-urgent' : undefined}
      style={{
        ...p.frame, position: 'relative', overflow: 'hidden', containerType: 'size',
        display: 'grid', alignItems: 'center', gap: '1em',
        ...(p.centered
          ? { gridTemplateColumns: 'auto minmax(0, max-content)', justifyContent: 'center' }
          : { gridTemplateColumns: 'auto minmax(0, 1fr)' }),
      }}
    >
      <Keyframes />
      <div style={{ position: 'relative', width: 'min(84cqh, 40cqw)', aspectRatio: '1', containerType: 'size' }}>
        <svg viewBox="0 0 120 120" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: 'rotate(-90deg)', overflow: 'visible' }}>
          <circle className="hsc-halo" cx="60" cy="60" r={R} fill="none" stroke={color} strokeWidth="3" opacity="0" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
          <circle cx="60" cy="60" r={R} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="9" />
          <circle
            className="hsc-move"
            cx="60" cy="60" r={R} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={CIRC} strokeDashoffset={offset}
          />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: center.big.length > 3 ? '22cqw' : '28cqw', fontWeight: 800, lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
            <Rolling text={center.big} />
          </div>
          {center.unit && <div style={{ fontSize: '7cqw', fontWeight: 600, opacity: SOFT, textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '1.5cqw' }}>{center.unit}</div>}
          {center.sub && <div style={{ fontSize: '7cqw', opacity: 0.4, fontVariantNumeric: 'tabular-nums' }}>{center.sub}</div>}
        </div>
      </div>
      <div style={{ display: 'grid', gap: '0.35em', minWidth: 0 }}>
        <Names p={p} />
        <Chip stage={stage} finishedText={p.finishedText} />
        <Times p={p} />
      </div>
      <LeaveMoment stage={stage} />
    </div>
  );
}

// ── Trip line ───────────────────────────────────────────────────────────

function tripText(left: Remaining, showSeconds: boolean): string {
  if (left.days > 0) return `${left.days}d ${left.hours}h`;
  if (left.hours > 0) return `${left.hours}:${pad2(left.minutes)}${showSeconds ? `:${pad2(left.seconds)}` : ''}`;
  return showSeconds ? `${left.minutes}:${pad2(left.seconds)}` : `${left.minutes} min`;
}

export function TripCard(p: StyleProps) {
  const msLeft = p.target.getTime() - p.now.getTime();
  const stage = stageOf(msLeft, p.readyMinutes, p.goMinutes);
  const color = STAGE_COLOR[stage];
  const driveMs = p.start ? p.start.getTime() - p.target.getTime() : null;
  const hasLeg = !!driveMs && driveMs > 0;
  const leaveAt = hasLeg ? TRIP_LEAVE_AT : 100;
  const pos = tripPosition(msLeft, p.windowMinutes, driveMs);
  const label = stage === 'left' ? p.finishedText : tripText(shown(p.target, p.now, p.showSeconds), p.showSeconds);
  const stop = (at: number) => (
    <div style={{ position: 'absolute', top: '50%', left: `${at}%`, width: '0.9em', height: '0.9em', margin: '-0.45em 0 0 -0.45em', borderRadius: '50%', background: '#000', border: '0.14em solid rgba(255,255,255,.55)' }} />
  );

  return (
    <div
      className={stage === 'go' || stage === 'left' ? 'hsc-urgent' : undefined}
      style={{ ...p.frame, position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '0.9em' }}
    >
      <Keyframes />
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: p.centered ? 'center' : 'space-between', gap: p.centered ? '1.2em' : '0.8em' }}>
        <Names p={p} size={1.25} />
        <div className="hsc-move" style={{ fontSize: stage === 'left' ? '1.4em' : '2em', fontWeight: 800, lineHeight: 1, color, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          {label}
        </div>
      </div>
      <div style={{ position: 'relative', height: '0.45em', borderRadius: 999, background: 'rgba(255,255,255,.12)', margin: '1.1em 0.45em 0' }}>
        <div className="hsc-move" style={{ position: 'absolute', inset: '0 auto 0 0', width: `${pos}%`, borderRadius: 'inherit', background: color }} />
        {stop(0)}
        {hasLeg && stop(leaveAt)}
        {stop(100)}
        <div className="hsc-move" style={{ position: 'absolute', bottom: '0.55em', left: `${pos}%`, width: '2.2em', marginLeft: '-1.1em' }}>
          <Car color="#f4f6f8" />
        </div>
      </div>
      {(p.showTarget || (p.showStart && p.start)) && (
        <div style={{ position: 'relative', height: '1.3em', fontSize: '0.72em', opacity: SOFT, whiteSpace: 'nowrap', margin: '0 0.6em' }}>
          <span style={{ position: 'absolute', left: 0 }}>{p.unreachable ? 'Not updating' : 'Now'}</span>
          {p.showTarget && (
            <span style={{ position: 'absolute', ...(hasLeg ? { right: `${100 - leaveAt}%`, marginRight: '-0.6em' } : { right: 0 }) }}>
              Leave <b>{p.formatTime(p.target)}</b>
            </span>
          )}
          {hasLeg && p.showStart && p.start && (
            <span style={{ position: 'absolute', right: 0 }}>Starts <b>{p.formatTime(p.start)}</b></span>
          )}
        </div>
      )}
    </div>
  );
}

// ── Flip clock ──────────────────────────────────────────────────────────

function flipGroups(left: Remaining, showSeconds: boolean): { digits: string; unit: string }[] {
  if (left.days > 0) return [{ digits: pad2(Math.min(left.days, 99)), unit: left.days === 1 ? 'day' : 'days' }, { digits: pad2(left.hours), unit: 'hrs' }];
  if (left.hours > 0 || !showSeconds) return [{ digits: pad2(left.hours), unit: 'hrs' }, { digits: pad2(left.minutes), unit: 'min' }];
  return [{ digits: pad2(left.minutes), unit: 'min' }, { digits: pad2(left.seconds), unit: 'sec' }];
}

export function FlipCard(p: StyleProps) {
  const msLeft = p.target.getTime() - p.now.getTime();
  const stage = stageOf(msLeft, p.readyMinutes, p.goMinutes);
  const color = STAGE_COLOR[stage];
  const groups = flipGroups(shown(p.target, p.now, p.showSeconds), p.showSeconds);
  const tile = 'min(11cqw, 23cqh)';

  return (
    <div
      className={stage === 'go' || stage === 'left' ? 'hsc-urgent' : undefined}
      style={{ ...p.frame, position: 'relative', overflow: 'hidden', containerType: 'size', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.35em', textAlign: 'center' }}
    >
      <Keyframes />
      <Names p={p} size={1} align="center" compact />
      {stage === 'left' ? (
        <div style={{ fontSize: '2.4em', fontWeight: 800, lineHeight: 1.1, color }}>{p.finishedText}</div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: `calc(${tile} * 0.25)` }}>
          {groups.map((g, gi) => (
            <React.Fragment key={gi}>
              {gi > 0 && <div style={{ fontSize: tile, fontWeight: 800, lineHeight: 1.4, opacity: 0.35 }}>:</div>}
              <div style={{ display: 'grid', gap: '0.25em', justifyItems: 'center' }}>
                <div style={{ display: 'flex', gap: `calc(${tile} * 0.12)` }}>
                  {[...g.digits].map((ch, i) => (
                    <div
                      key={`${gi}-${i}-${ch}`}
                      className="hsc-flip hsc-move"
                      style={{
                        position: 'relative', width: tile, height: `calc(${tile} * 1.4)`, borderRadius: `calc(${tile} * 0.14)`,
                        background: '#1a1d22', color: '#f4f6f8', display: 'grid', placeItems: 'center',
                        fontSize: tile, fontWeight: 800, fontVariantNumeric: 'tabular-nums', overflow: 'hidden',
                        boxShadow: `inset 0 calc(${tile} * -0.05) 0 ${color}`,
                      }}
                    >
                      {ch}
                      <div style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 2, background: '#000' }} />
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: '0.55em', fontWeight: 600, opacity: SOFT, textTransform: 'uppercase', letterSpacing: '0.08em', lineHeight: 1 }}>{g.unit}</div>
              </div>
            </React.Fragment>
          ))}
        </div>
      )}
      <div style={{ display: 'grid', justifyItems: 'center', gap: '0.25em' }}>
        {stage !== 'left' && <div style={{ justifySelf: 'center' }}><Chip stage={stage} finishedText={p.finishedText} /></div>}
        <Times p={p} align="center" />
      </div>
    </div>
  );
}
