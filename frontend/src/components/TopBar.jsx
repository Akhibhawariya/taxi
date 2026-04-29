import React from 'react';
import { Zap, Activity, User, Truck } from 'lucide-react';

export default function TopBar({ connected, drivers, surge, uiMode = 'rider', onUiModeChange }) {
  const available = drivers.filter((d) => d.status === 'AVAILABLE').length;
  const onTrip    = drivers.filter((d) => d.status === 'ON_TRIP').length;
  const isHigh    = surge && surge.multiplier > 1.0;
  const isDriverConsole = uiMode === 'driver';

  return (
    <div className="topbar">
      <div className="topbar-logo">
        <div className="topbar-logo-icon">🚗</div>
        <span>RideOps</span>
      </div>

      <div className="topbar-mode-switch" role="tablist" aria-label="App view">
        <button
          type="button"
          role="tab"
          aria-selected={!isDriverConsole}
          className={`topbar-mode-btn ${!isDriverConsole ? 'active' : ''}`}
          onClick={() => onUiModeChange?.('rider')}
        >
          <User size={14} /> Rider
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isDriverConsole}
          className={`topbar-mode-btn ${isDriverConsole ? 'active' : ''}`}
          onClick={() => onUiModeChange?.('driver')}
        >
          <Truck size={14} /> Driver
        </button>
      </div>

      <div className="topbar-divider" />

      {isDriverConsole ? (
        <div className="topbar-stats">
          <div className="stat-item">
            <span className="stat-label">Drivers online</span>
            <span className="stat-value green">{available}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">On trip</span>
            <span className="stat-value cyan">{onTrip}</span>
          </div>
          <div className="stat-item">
            <span className="stat-label">Total</span>
            <span className="stat-value">{drivers.length}</span>
          </div>
        </div>
      ) : (
        <div className="topbar-fill" aria-hidden />
      )}

      <div className="topbar-trailing">
        {surge && (
          <div className={`surge-badge ${!isHigh ? 'normal' : ''}`}>
            <Zap size={12} />
            {isHigh
              ? `${surge.multiplier}× Surge — ${surge.demand} req / ${surge.supply} drivers`
              : `1.0× No surge`}
          </div>
        )}

        <div className="topbar-divider" />

        <div className={`conn-pill ${connected ? 'connected' : ''}`}>
          <span className={`conn-dot ${connected ? 'pulse' : ''}`} />
          {connected ? 'Live' : 'Offline'}
          <Activity size={10} />
        </div>
      </div>
    </div>
  );
}
