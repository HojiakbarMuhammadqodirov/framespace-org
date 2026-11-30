import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'framer-motion'

/**
 * A short, silent, looping product clip — the kind that shows a flow instead
 * of describing it.
 *
 * It is built to be honest about missing media. The clip and its poster may
 * not exist yet (they are recorded from the real app later), so nothing is
 * assumed:
 *
 *  - the designed `placeholder` always sits underneath;
 *  - the poster `<img>` is layered on top and removes itself on error;
 *  - the `<video>` is only mounted once a HEAD request near the viewport
 *    confirms a real `video/*` file. An SPA host answering a missing path
 *    with index.html (200, text/html) counts as missing, so the browser never
 *    paints its broken-media frame.
 *
 * Playback only runs while the clip is on screen. Under prefers-reduced-motion
 * it never starts by itself: the poster stays, and a play button lets the
 * visitor opt in. When it does run, a pause button is always available
 * (WCAG 2.2.2: anything that moves for more than five seconds can be paused).
 */
type Probe = 'idle' | 'ready' | 'missing'

const probeCache = new Map<string, Promise<boolean>>()

function probe(src: string): Promise<boolean> {
  let pending = probeCache.get(src)
  if (!pending) {
    pending = fetch(src, { method: 'HEAD' })
      .then((res) => res.ok && (res.headers.get('content-type') ?? '').startsWith('video/'))
      .catch(() => false)
    probeCache.set(src, pending)
  }
  return pending
}

export function LoopVideo({
  src,
  poster,
  label,
  playLabel,
  pauseLabel,
  placeholder,
  className,
}: {
  src: string
  poster?: string
  /** What the clip shows, for assistive tech. */
  label: string
  playLabel: string
  pauseLabel: string
  /** Rendered beneath everything; the only thing visible when no media exists. */
  placeholder: ReactNode
  className?: string
}) {
  const reduced = useReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<Probe>('idle')
  const [posterOk, setPosterOk] = useState(Boolean(poster))
  const [inView, setInView] = useState(false)
  const [playing, setPlaying] = useState(false)
  // null = follow the default (autoplay unless reduced motion); a boolean is
  // the visitor's own choice and always wins.
  const [choice, setChoice] = useState<boolean | null>(null)

  // Watch the viewport: the probe fires on first approach, playback follows.
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '200px 0px', threshold: 0 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!inView || state !== 'idle') return
    let alive = true
    probe(src).then((ok) => {
      if (alive) setState(ok ? 'ready' : 'missing')
    })
    return () => {
      alive = false
    }
  }, [inView, state, src])

  const wantsPlay = choice ?? !reduced

  useEffect(() => {
    const video = videoRef.current
    if (!video || state !== 'ready') return
    if (inView && wantsPlay) {
      const attempt = video.play()
      if (attempt) attempt.catch(() => setPlaying(false))
    } else {
      video.pause()
    }
  }, [inView, wantsPlay, state])

  const showVideo = state === 'ready'

  return (
    <div
      ref={rootRef}
      className={['fs-loopvid', className].filter(Boolean).join(' ')}
      data-playing={playing}
      role="group"
      aria-label={label}
    >
      <style href="fs-loopvid" precedence="medium">{`
        .fs-loopvid { position: relative; overflow: hidden; isolation: isolate; }
        .fs-loopvid__layer { position: absolute; inset: 0; width: 100%; height: 100%; }
        .fs-loopvid__layer img, .fs-loopvid video { width: 100%; height: 100%; object-fit: cover; }
        .fs-loopvid video { opacity: 0; transition: opacity 600ms var(--ease-fluid); }
        .fs-loopvid[data-playing='true'] video { opacity: 1; }
        .fs-loopvid__toggle {
          position: absolute;
          z-index: 3;
          right: 12px;
          bottom: 12px;
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          border: 0;
          border-radius: var(--radius-full);
          background: rgba(42, 29, 22, 0.5);
          color: #f6f1e9;
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          cursor: pointer;
          opacity: 0.85;
          transition: opacity var(--d-fast) var(--ease), transform var(--d-fast) var(--ease);
        }
        .fs-loopvid__toggle:hover { opacity: 1; }
        .fs-loopvid__toggle:active { transform: scale(0.94); }
        @media (pointer: coarse) {
          .fs-loopvid__toggle { width: 44px; height: 44px; }
        }
      `}</style>

      <div className="fs-loopvid__layer" aria-hidden="true">
        {placeholder}
      </div>

      {poster && posterOk && (
        <div className="fs-loopvid__layer" aria-hidden="true">
          <img src={poster} alt="" loading="lazy" decoding="async" onError={() => setPosterOk(false)} />
        </div>
      )}

      {showVideo && (
        <video
          ref={videoRef}
          className="fs-loopvid__layer"
          src={src}
          poster={posterOk ? poster : undefined}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => {
            setPlaying(false)
            setState('missing')
          }}
        />
      )}

      {showVideo && (
        <button
          type="button"
          className="fs-loopvid__toggle"
          aria-label={wantsPlay ? pauseLabel : playLabel}
          aria-pressed={wantsPlay}
          onClick={() => setChoice(!wantsPlay)}
        >
          {wantsPlay ? (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor" />
              <rect x="7.4" y="1.5" width="2.6" height="9" rx="0.8" fill="currentColor" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 1.6v8.8a.6.6 0 0 0 .9.5l7-4.4a.6.6 0 0 0 0-1L3.9 1.1a.6.6 0 0 0-.9.5Z" fill="currentColor" />
            </svg>
          )}
        </button>
      )}
    </div>
  )
}
