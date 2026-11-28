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
  const stationLabel = snap.activeTab === 'casefiles' ? 'BENCH' : snap.activeTab === 'credentials' ? 'KEEPER' : 'UPLINK';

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

function WorldBubble() {
  const [snap, setSnap] = useState(worldState);

  useEffect(() => world.subscribe((snapshot) => setSnap({ ...snapshot })), []);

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
    >
      {snap.robotBubble}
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
    ['activeTab', snap?.activeTab],
    ['cursor world', snap ? `${snap.cursorWorld?.x?.toFixed(2) ?? '0.00'}, ${snap.cursorWorld?.y?.toFixed(2) ?? '0.00'}` : '—'],
    ['robot world', snap?.robotWorld ? `${snap.robotWorld.x.toFixed(2)}, ${snap.robotWorld.y.toFixed(2)}` : '—'],
    ['robot height px', snap?.robotHeightPx?.toFixed(1) ?? '—'],
    ['robot feet y', snap?.robotFeetY == null ? '—' : `${snap.robotFeetY.toFixed(0)} px`],
    ['robotState', snap?.robotState || '—'],
    ['currentAction', snap?.currentAction || '—'],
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
 * Persistent, full-viewport world layer.
 * z-index sits above the dossier paper but below every card and line of copy,
 * so a station can move behind the sheet and still remain part of the page.
 */
export default function WorldCanvas({ enabled }) {
  if (!enabled) return null;

  return (
    <WorldBoundary>
      <div className="world-layer" aria-hidden="true">
        <RuntimeHost />
      </div>
      <WorldHUD />
      <WorldBubble />
      <WorldDebug />
    </WorldBoundary>
  );
}
