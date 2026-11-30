import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'

import { Seo } from '@/lib/seo'
import { loadProjects } from '@/lib/storage.js'
import { LiveExperience } from '@/features/live'
import type { LiveProject } from '@/features/live'
import { useEntitlement } from '@/features/paywall/hooks'
import { LockedCard } from '@/features/paywall/Paywall'

/**
 * `/app/projects/:id/live` — "See by yourself".
 *
 * Thin on purpose: find the project, own the head, hand everything else to the
 * feature. The router is wired elsewhere; this file only exports the component.
 *
 * Projects live in `localStorage` under the frozen `framespace.projects.v1`
 * key. With no `:id` — or an id that no longer resolves, which happens when
 * the 12-project cap has evicted it — the most recent project is opened
 * instead of erroring, because the person pressing this button is standing in
 * a room holding a phone up and wants to see something.
 */
export function Live() {
  const { t } = useTranslation()
  const params = useParams<{ id?: string }>()
  const navigate = useNavigate()
  const [projects, setProjects] = useState<LiveProject[] | null>(null)

  useEffect(() => {
    // Reading is synchronous but can throw in private mode; `loadProjects`
    // already swallows that and returns [].
    setProjects(loadProjects() as LiveProject[])
  }, [])

  const project = useMemo(() => {
    if (!projects) return null
    if (params.id) {
      const match = projects.find((p) => p.id === params.id)
      if (match) return match
    }
    return projects[0] ?? null
  }, [projects, params.id])

  const projectId = project?.id ?? params.id ?? 'unsaved'
  const vr = useEntitlement('vrAr')

  // Back only when there is an in-app page to go back to. Opened from a QR
  // code or a shared link, `navigate(-1)` would leave the site entirely.
  const exit = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(project?.id ? `/app/projects/${project.id}` : '/app', { replace: true })
  }

  return (
    <>
      <Seo
        title={t('live.meta.title')}
        description={t('live.meta.description')}
        path={params.id ? `/app/projects/${params.id}/live` : '/app/live'}
        noindex
      />

      {/* Gyroscope look-around and WebXR AR are Premium (`vrAr`). The server
          has nothing to enforce here (it is all on-device), so this is the gate. */}
      {!vr.ready ? null : !vr.allowed ? (
        <LiveGate onExit={exit} />
      ) : /* `projects === null` is the one tick before localStorage is read. The
          feature's own "no renders" state would flash in that tick, so hold. */
      projects === null ? null : (
        <LiveExperience
          project={project}
          projectId={projectId}
          onExit={exit}
          onCapture={() => navigate('/app/capture')}
        />
      )}
    </>
  )
}

const GATE_CSS = `
.fsl-gate {
  min-height: 100dvh;
  display: grid;
  align-content: center;
  justify-items: start;
  gap: var(--s5);
  max-width: 520px;
  margin-inline: auto;
  padding: var(--s8) var(--s4) calc(var(--s8) + env(safe-area-inset-bottom, 0px));
}
.fsl-gate__eyebrow {
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--accent);
}
.fsl-gate__title {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 500;
  font-size: var(--step-3);
  line-height: 1.05;
  letter-spacing: -0.015em;
  color: var(--text-strong);
}
.fsl-gate__body { margin: 0; color: var(--text-muted); line-height: var(--lh-body); }
.fsl-gate__card { width: 100%; }
.fsl-gate__back {
  min-height: var(--tap, 44px);
  padding: 0 var(--s4);
  border: 1px solid var(--bezel-ring);
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
.fsl-gate__back:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
`

function LiveGate({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation()
  return (
    <main className="fsl-gate">
      <style href="fs-live-gate" precedence="medium">
        {GATE_CSS}
      </style>
      <span className="fsl-gate__eyebrow">{t('live.gate.eyebrow')}</span>
      <h1 className="fsl-gate__title">{t('live.gate.title')}</h1>
      <p className="fsl-gate__body">{t('live.gate.body')}</p>
      <div className="fsl-gate__card">
        <LockedCard feature="vrAr" />
      </div>
      <button type="button" className="fsl-gate__back" onClick={onExit}>
        {t('live.gate.back')}
      </button>
    </main>
  )
}

export default Live
