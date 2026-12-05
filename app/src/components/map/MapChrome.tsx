import { Icon } from '../Icon';

export function MapControls({ onIn, onOut, onReset }: { onIn: () => void; onOut: () => void; onReset: () => void }) {
  return (
    <div className="map-ctl-stack">
      <div className="map-ctl" role="group" aria-label="Zoom">
        <button onClick={onIn} aria-label="Zoom in">
          <Icon name="plus" size={18} />
        </button>
        <button onClick={onOut} aria-label="Zoom out">
          <Icon name="minus" size={18} />
        </button>
      </div>
      <div className="map-ctl">
        <button onClick={onReset} aria-label="Show every board">
          <Icon name="map" size={18} />
        </button>
      </div>
    </div>
  );
}

export function MapLoading() {
  return (
    <div className="map-loading" role="status">
      <span className="map-loading-pill t-foot">
        <span className="spinner" aria-hidden="true" />
        Loading the map of Chennai…
      </span>
    </div>
  );
}
