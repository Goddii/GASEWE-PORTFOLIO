import React, { Component, useEffect, useRef, useState } from 'react';
import world, { worldState } from './worldStore';
import { ROBOT_ACTION_NAMES } from './robotActions';

class WorldBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('[world] runtime unavailable', error);
    world.set({ webgl: 'unavailable' });
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

function WorldHUD() {
  const [snap, setSnap] = useState(worldState);
  const [quiet, setQuiet] = useState(false);

  useEffect(() => world.subscribe((snapshot) => setSnap({ ...snapshot })), []);

  useEffect(() => {
    if (snap.webgl !== 'ready') return undefined;
    const timer = window.setTimeout(() => setQuiet(true), 5000);
    return () => window.clearTimeout(timer);
  }, [snap.webgl]);

  const failed = snap.webgl === 'unavailable';
  const loading = snap.webgl === 'pending' || snap.webgl === 'loading';
  const station = snap.activeTab !== 'dossier' ? snap.stationStatus[snap.activeTab] : null;
  const stationLabel = snap.activeTab === 'casefiles' ? 'INDEX' : snap.activeTab === 'credentials' ? 'KEEPER' : 'UPLINK';

  if (failed) {
    return (
      <div className="world-hud world-hud--offline" role="status">
        <span className="world-hud__dot" />
        FIELD FEED OFFLINE // PAGE OPERATIONAL
      </div>
    );
  }

  return (
    <div className={`world-hud ${loading ? 'is-loading' : ''} ${quiet ? 'is-quiet' : ''}`} role="status" aria-live="polite">
      <span className="world-hud__dot" />
      <span>
        {loading ? 'FIELD FEED // SYNCING' : 'FIELD FEED // LIVE'}
        {station === 'loading' && ` · ${stationLabel} SYNC`}
        {station === 'failed' && ` · ${stationLabel} OFFLINE`}
      </span>
    </div>
  );
}

function SpeechBubble() {
  const [snap, setSnap] = useState(worldState);

  useEffect(() => world.subscribe((snapshot) => setSnap({ ...snapshot })), []);

  useEffect(() => {
    if (!snap.robotBubble) return undefined;
    const dur = snap.robotBubbleDuration || 3000;
    const timer = window.setTimeout(() => {
      world.dismissBubble();
    }, dur);
    return () => window.clearTimeout(timer);
  }, [snap.robotBubble, snap.robotBubbleAt, snap.robotBubbleDuration]);

  if (!snap.robotBubble || snap.robotFeetY == null || snap.positionX == null) return null;
  const height = snap.robotHeightPx || 140;

  return (
    <div
      className="robot-bubble"
      style={{
        left: `${snap.positionX}px`,
        top: `${snap.robotFeetY - height - 16}px`,
      }}
      role="status"
      aria-live="polite"
    >
      {snap.robotBubble}
    </div>
  );
}

function WorldContactPulse() {
  const [pulse, setPulse] = useState(null);

  useEffect(() => {
    return world.subscribe((snap) => {
      if (snap.pointPulse && snap.pointPulse.at !== pulse?.at) {
        setPulse(snap.pointPulse);
        const timer = window.setTimeout(() => {
          setPulse(null);
        }, 900);
        return () => window.clearTimeout(timer);
      }
    });
  }, [pulse]);

  if (!pulse) return null;

  return (
    <div
      className="robot-point-pulse"
      style={{ left: `${pulse.x}px`, top: `${pulse.y}px` }}
      aria-hidden="true"
    >
      <div className="robot-point-pulse__ring" />
      <div className="robot-point-pulse__cross-h" />
      <div className="robot-point-pulse__cross-v" />
    </div>
  );
}

const CONFETTI_OFFSETS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const dist = 34 + (i % 3) * 16;
  return {
    dx: `${Math.cos(angle) * dist}px`,
    dy: `${Math.sin(angle) * dist - 14}px`,
  };
});

function WorldEasterEggBurst() {
  const [burst, setBurst] = useState(null);

  useEffect(() => {
    return world.subscribe((snap) => {
      if (snap.easterEggBurst && snap.easterEggBurst.at !== burst?.at) {
        setBurst(snap.easterEggBurst);
      }
    });
  }, [burst]);

  useEffect(() => {
    if (!burst) return undefined;
    const timer = window.setTimeout(() => setBurst(null), 900);
    return () => window.clearTimeout(timer);
  }, [burst]);

  if (!burst) return null;

  return (
    <div
      className="robot-confetti"
      style={{ left: `${burst.x}px`, top: `${burst.y}px` }}
      aria-hidden="true"
    >
      {CONFETTI_OFFSETS.map((off, idx) => (
        <span
          key={idx}
          className="robot-confetti__dot"
          style={{ '--dx': off.dx, '--dy': off.dy }}
        />
      ))}
    </div>
  );
}

function OrbTagOverlay() {
  const [snap, setSnap] = useState(worldState);

  useEffect(() => world.subscribe((snapshot) => setSnap({ ...snapshot })), []);

  if (!snap.orbTag) return null;

  return (
    <div
      className={`orb-tag ${snap.orbTag.status === 'squashed' ? 'is-squashed' : ''}`}
      style={{ left: `${snap.orbTag.x}px`, top: `${snap.orbTag.y}px` }}
      role="status"
      aria-live="polite"
    >
      {snap.orbTag.text}
    </div>
  );
}

function BugHologramPanel() {
  const [snap, setSnap] = useState(worldState);

  useEffect(() => world.subscribe((snapshot) => setSnap({ ...snapshot })), []);

  if (!snap.bugPanel) return null;
  const safeX = typeof window !== 'undefined'
    ? Math.min(Math.max(150, snap.bugPanel.x), window.innerWidth - 150)
    : snap.bugPanel.x;
  const safeY = Math.max(120, snap.bugPanel.y - 18);

  return (
    <div
      className="bug-hologram"
      style={{ left: `${safeX}px`, top: `${safeY}px` }}
      role="status"
      aria-live="polite"
    >
      <div className="bug-hologram__head">
        <span className="bug-hologram__dot" aria-hidden="true" />
        <span>RESOLVED // {snap.bugPanel.slug}</span>
      </div>
      <p className="bug-hologram__msg">{snap.bugPanel.message}</p>
    </div>
  );
}

function WorldDebug() {
  const [open, setOpen] = useState(false);
  const [snap, setSnap] = useState(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'd' && event.key !== 'D') return;
      const el = event.target;
      if (el?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const read = () => setSnap({ ...worldState });
    read();
    const id = window.setInterval(read, 100);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;
  const typedLength = Object.values(snap?.dispatch || {}).join('').length;
  const fields = [
    ['state', snap?.robotState || '—'],
    ['action', snap?.currentAction || '—'],
    ['pointTarget', snap?.pointTarget || '—'],
    ['followTimer', snap?.followTimer != null ? `${Number(snap.followTimer).toFixed(1)}s` : '—'],
    ['guideMode', snap?.guideMode ? 'ON' : 'OFF'],
    ['visitCount', snap?.visitCount ?? 1],
    ['easterEgg click count', snap?.easterEggClicks ?? 0],
    ['anomalyState', snap?.anomalyState || 'IDLE'],
    ['anomalyTimer', snap?.anomalyTimer ? `${Number(snap.anomalyTimer).toFixed(1)}s` : '0.0s'],
    ['nextSpawnIn', snap?.nextSpawnIn != null ? `${Number(snap.nextSpawnIn).toFixed(1)}s` : '—'],
    ['orbPosition', snap?.orbPosition ? `${snap.orbPosition.x.toFixed(2)}, ${snap.orbPosition.y.toFixed(2)}` : '—'],
    ['scenario2Cooldown', snap?.scenario2Cooldown > 0 ? `${Number(snap.scenario2Cooldown).toFixed(1)}s` : '0.0s'],
    ['activeTab', snap?.activeTab],
    ['cursor world', snap ? `${snap.cursorWorld?.x?.toFixed(2) ?? '0.00'}, ${snap.cursorWorld?.y?.toFixed(2) ?? '0.00'}` : '—'],
    ['robot world', snap?.robotWorld ? `${snap.robotWorld.x.toFixed(2)}, ${snap.robotWorld.y.toFixed(2)}` : '—'],
    ['robot height px', snap?.robotHeightPx?.toFixed(1) ?? '—'],
    ['robot feet y', snap?.robotFeetY == null ? '—' : `${snap.robotFeetY.toFixed(0)} px`],
    ['action blend', Number(snap?.actionWeight || 0).toFixed(2)],
    ['facing yaw', Number(snap?.facingYaw || 0).toFixed(2)],
    ['speedProfile', snap?.speedProfile || '—'],
    ['walk clip rate', Number(snap?.walkClipRate || 0).toFixed(2)],
    ['ground speed', Number(snap?.groundSpeed || 0).toFixed(2)],
    ['positionX', snap?.positionX == null ? '—' : `${snap.positionX.toFixed(0)} px`],
    ['targetX', snap?.targetX == null ? '—' : `${snap.targetX.toFixed(0)} px`],
    ['cursorDistance', snap?.cursorDistance == null ? '—' : `${snap.cursorDistance.toFixed(0)} px`],
    ['hoveredCardId', snap?.hoveredCard?.slug || '—'],
    ['bench desk w×h×d', snap?.benchMetrics ? `${snap.benchMetrics.desk.w.toFixed(2)}×${snap.benchMetrics.desk.h.toFixed(2)}×${snap.benchMetrics.desk.d.toFixed(2)} u` : '—'],
    ['monitor w×h×d', snap?.benchMetrics ? `${snap.benchMetrics.monitor.w.toFixed(2)}×${snap.benchMetrics.monitor.h.toFixed(2)}×${snap.benchMetrics.monitor.d.toFixed(2)} u` : '—'],
    ['keeper head yaw/pitch', snap ? `${Number(snap.keeperHeadYaw || 0).toFixed(2)} / ${Number(snap.keeperHeadPitch || 0).toFixed(2)}` : '—'],
    ['keeper beam', snap ? `${Number(snap.keeperBeam || 0).toFixed(2)}${snap.keeperScan ? ` → ${snap.keeperScan.x.toFixed(0)}, ${snap.keeperScan.y.toFixed(0)}px` : ''}` : '—'],
    ['monitorMode', snap?.monitorMode || '—'],
    ['benchScreen', snap?.benchScreen || '—'],
    ['isTyping', snap?.isTyping ? 'yes' : 'no'],
    ['typed text length', typedLength],
    ['scroll velocity', Number(snap?.scrollVelocity || 0).toFixed(2)],
    ['idle seconds', Number(snap?.idleSeconds || 0).toFixed(1)],
    ['currentAnimation', snap?.currentAnimation || '—'],
    ['head yaw', Number(snap?.headYaw || 0).toFixed(2)],
    ['head pitch', Number(snap?.headPitch || 0).toFixed(2)],
    ['wrist error', Number(snap?.wristError || 0).toFixed(3)],
    ['phase', snap?.transition?.phase || '—'],
    ['fps', snap?.fps || '—'],
  ];

  return (
    <aside className="world-debug" aria-label="3D world debug telemetry">
      <div className="world-debug__head">
        <span>FIELD DEBUG // D TO CLOSE</span>
      </div>
      <dl className="world-debug__grid">
        {fields.map(([label, value]) => (
          <div key={label} className="world-debug__row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="world-debug__actions">
        <div className="world-debug__actions-title">STICK POINTING</div>
        <button
          type="button"
          className="world-debug__action"
          style={{ width: '100%', marginBottom: '6px', borderColor: 'rgba(0, 240, 255, 0.5)', color: '#67e8f9', fontWeight: 600 }}
          title="Point stick at hovered element"
          disabled={snap?.reducedMotion || snap?.skipMotion || snap?.webgl !== 'ready'}
          onClick={() => {
            const hoveredCard = snap?.hoveredCard ? document.querySelector(`[data-case-slug="${snap.hoveredCard.slug}"]`) : null;
            const hoveredEl = hoveredCard || document.querySelector(':hover') || document.querySelector('[data-guide]') || document.querySelector('h1, h2, button, a');
            if (hoveredEl) {
              world.pointAt(hoveredEl, { label: hoveredEl.dataset?.guide || hoveredEl.tagName.toLowerCase() });
            }
          }}
        >
          POINT AT HOVERED ELEMENT
        </button>
        <button
          type="button"
          className="world-debug__action"
          style={{ width: '100%', marginBottom: '6px', borderColor: 'rgba(0, 240, 255, 0.35)', color: '#67e8f9' }}
          title="Force robot to follow cursor for 4.5s"
          disabled={snap?.reducedMotion || snap?.skipMotion || snap?.webgl !== 'ready'}
          onClick={() => world.forceFollowCursor()}
        >
          FORCE FOLLOW CURSOR
        </button>
        <div className="world-debug__action-grid" style={{ marginBottom: '8px' }}>
          <button
            type="button"
            className="world-debug__action"
            style={{ borderColor: 'rgba(0, 240, 255, 0.45)', color: '#67e8f9' }}
            title="Spawn an anomaly orb now"
            disabled={snap?.webgl !== 'ready'}
            onClick={() => world.spawnAnomalyNow()}
          >
            Spawn anomaly now
          </button>
          <button
            type="button"
            className="world-debug__action"
            style={{ borderColor: 'rgba(0, 240, 255, 0.45)', color: '#67e8f9' }}
            title="Spawn a found-bug orb now"
            disabled={snap?.webgl !== 'ready'}
            onClick={() => world.spawnBugNow()}
          >
            Spawn found-bug now
          </button>
        </div>
        <div className="world-debug__actions-title">FORCE ACTION</div>
        <div className="world-debug__action-grid">
          {ROBOT_ACTION_NAMES.map((action) => (
            <button
              key={action}
              type="button"
              className="world-debug__action"
              title={`Play ${action}`}
              disabled={snap?.reducedMotion || snap?.skipMotion || snap?.transition || !snap?.actionRigReady || snap?.webgl !== 'ready'}
              onClick={() => world.forceRobotAction(action)}
            >
              {action}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

function RuntimeHost() {
  const hostRef = useRef(null);

  useEffect(() => {
    let instance;
    let cancelled = false;
    world.set({ webgl: 'loading' });

    import('./createWorld').then(({ createWorld }) => {
      if (cancelled || !hostRef.current) return;
      createWorld(hostRef.current, (status) => {
        if (status === 'ready') world.set({ webgl: 'ready' });
      }).then((worldInstance) => {
        if (!cancelled) instance = worldInstance;
        else worldInstance?.dispose();
      });
    }).catch((error) => {
      console.warn('[world] failed to start', error);
      world.set({ webgl: 'unavailable' });
    });

    return () => {
      cancelled = true;
      instance?.dispose();
    };
  }, []);

  return <div className="world-layer__stage" ref={hostRef} />;
}

/**
 * Persistent, full-viewport world layer. The scene moves in front of page
 * content only while the active chapter's header patrol lane is visible.
 */
export default function WorldCanvas({ enabled }) {
  const [activeTab, setActiveTab] = useState(worldState.activeTab);
  const [patrolLaneVisible, setPatrolLaneVisible] = useState(false);
  const [transitioning, setTransitioning] = useState(Boolean(worldState.transition));

  useEffect(() => world.subscribe(({ activeTab: nextTab, transition }) => {
    setActiveTab((currentTab) => currentTab === nextTab ? currentTab : nextTab);
    setTransitioning(Boolean(transition));
  }), []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') {
      setPatrolLaneVisible(false);
      return undefined;
    }

    let observedLane = null;
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      setPatrolLaneVisible(entry.isIntersecting);
    });
    const observeLane = () => {
      const lane = document.querySelector(`[data-world-patrol="${activeTab}"]`);
      if (lane === observedLane) return;
      if (observedLane) intersectionObserver.unobserve(observedLane);
      observedLane = lane;
      if (observedLane) intersectionObserver.observe(observedLane);
      else setPatrolLaneVisible(false);
    };
    const mutationObserver = new MutationObserver(observeLane);
    mutationObserver.observe(document.body, { childList: true, subtree: true });
    observeLane();

    return () => {
      mutationObserver.disconnect();
      intersectionObserver.disconnect();
    };
  }, [activeTab]);

  if (!enabled) return null;

  const foregroundClass = !patrolLaneVisible || transitioning
    ? 'world-layer--paused'
    : activeTab === 'casefiles'
      ? 'world-layer--foreground'
      : '';

  return (
    <WorldBoundary>
      <div
        className={`world-layer ${foregroundClass}`}
        aria-hidden="true"
      >
        <RuntimeHost />
      </div>
      <WorldHUD />
      <SpeechBubble />
      <OrbTagOverlay />
      <BugHologramPanel />
      <WorldContactPulse />
      <WorldEasterEggBurst />
      <WorldDebug />
    </WorldBoundary>
  );
}
