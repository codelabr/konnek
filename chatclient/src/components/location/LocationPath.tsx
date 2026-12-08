import { useMemo } from 'react';
import { Polyline, CircleMarker } from 'react-leaflet';
import type { LatLngExpression } from 'leaflet';

interface LocationPoint {
  latitude: number;
  longitude: number;
  recordedAt: string;
}

interface LocationPathProps {
  points: LocationPoint[];
  color?: string;
  showPoints?: boolean;
  currentPointIndex?: number;
  opacity?: number;
}

export function LocationPath({
  points,
  color = '#1f52d6',
  showPoints = false,
  currentPointIndex,
  opacity = 0.8,
}: LocationPathProps) {
  const pathPositions = useMemo<LatLngExpression[]>(() => {
    return points.map((point) => [point.latitude, point.longitude]);
  }, [points]);

  // If currentPointIndex is provided, only show path up to that point
  const visiblePositions = useMemo<LatLngExpression[]>(() => {
    if (currentPointIndex === undefined) {
      return pathPositions;
    }
    return pathPositions.slice(0, currentPointIndex + 1);
  }, [pathPositions, currentPointIndex]);

  // Future path (dimmed)
  const futurePositions = useMemo<LatLngExpression[]>(() => {
    if (currentPointIndex === undefined) {
      return [];
    }
    return pathPositions.slice(currentPointIndex);
  }, [pathPositions, currentPointIndex]);

  if (points.length < 2) {
    return null;
  }

  return (
    <>
      {/* Future path (dimmed) */}
      {futurePositions.length > 1 && (
        <Polyline
          positions={futurePositions}
          color={color}
          weight={3}
          opacity={0.3}
          dashArray="5, 10"
        />
      )}

      {/* Traveled path */}
      <Polyline
        positions={visiblePositions}
        color={color}
        weight={4}
        opacity={opacity}
        lineCap="round"
        lineJoin="round"
      />

      {/* Path points */}
      {showPoints && points.map((point, index) => {
        // Determine if this point should be highlighted
        const isCurrentPoint = currentPointIndex !== undefined && index === currentPointIndex;
        const isFuturePoint = currentPointIndex !== undefined && index > currentPointIndex;
        const isStartPoint = index === 0;
        const isEndPoint = index === points.length - 1;

        // Skip most intermediate points for cleaner visualization
        if (!isCurrentPoint && !isStartPoint && !isEndPoint && !isFuturePoint && index % 5 !== 0) {
          return null;
        }

        return (
          <CircleMarker
            key={`${point.latitude}-${point.longitude}-${index}`}
            center={[point.latitude, point.longitude]}
            radius={isStartPoint || isEndPoint || isCurrentPoint ? 6 : 3}
            fillColor={
              isCurrentPoint ? '#ef4444' :
              isStartPoint ? '#22c55e' :
              isEndPoint ? '#3b82f6' :
              isFuturePoint ? '#9ca3af' :
              color
            }
            color={
              isCurrentPoint ? '#fff' :
              isStartPoint ? '#fff' :
              isEndPoint ? '#fff' :
              'transparent'
            }
            weight={isCurrentPoint || isStartPoint || isEndPoint ? 2 : 0}
            fillOpacity={isFuturePoint ? 0.3 : 0.9}
          />
        );
      })}
    </>
  );
}
