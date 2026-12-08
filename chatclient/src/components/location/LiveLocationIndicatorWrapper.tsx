import { useLiveLocation } from '../../contexts/liveLocationContextValue';
import { LiveLocationIndicator } from './LiveLocationIndicator';

export function LiveLocationIndicatorWrapper() {
  const { activeLocations, stopTracking, stopAllTracking } = useLiveLocation();

  return (
    <LiveLocationIndicator
      activeLocations={activeLocations}
      onStop={stopTracking}
      onStopAll={stopAllTracking}
    />
  );
}
