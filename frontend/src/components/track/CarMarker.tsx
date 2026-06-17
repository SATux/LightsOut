import { useState, useCallback } from 'react';

export interface CarMarkerProps {
  /** SVG x-coordinate for the marker */
  x: number;
  /** SVG y-coordinate for the marker */
  y: number;
  /** Driver racing number */
  driverNumber: number;
  /** Driver full name */
  driverName: string;
  /** Team color hex string (e.g., '#E8002D') */
  teamColor: string;
  /** Current speed in km/h */
  speed?: number;
  /** Current race position */
  position?: number;
  /** Gap to leader in seconds */
  gapToLeader?: number;
}

/**
 * SVG car marker showing driver number with team color.
 * Displays a tooltip on hover/focus with driver details.
 */
export function CarMarker({
  x,
  y,
  driverNumber,
  driverName,
  teamColor,
  speed,
  position,
  gapToLeader,
}: CarMarkerProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  const handleShowTooltip = useCallback(() => setShowTooltip(true), []);
  const handleHideTooltip = useCallback(() => setShowTooltip(false), []);

  const markerRadius = 8;
  const tooltipWidth = 160;
  const tooltipHeight = 72;
  const tooltipOffsetY = -markerRadius - tooltipHeight - 4;

  return (
    <g
      className="car-marker"
      transform={`translate(${x}, ${y})`}
      data-driver={driverNumber}
      onMouseEnter={handleShowTooltip}
      onMouseLeave={handleHideTooltip}
      onFocus={handleShowTooltip}
      onBlur={handleHideTooltip}
      tabIndex={0}
      role="img"
      aria-label={`Driver ${driverNumber} ${driverName}${position != null ? `, Position ${position}` : ''}${speed != null ? `, ${speed} km/h` : ''}`}
    >
      {/* Car marker circle */}
      <circle
        cx={0}
        cy={0}
        r={markerRadius}
        fill={teamColor}
        stroke="#ffffff"
        strokeWidth={1.5}
      />
      {/* Driver number label */}
      <text
        x={0}
        y={0}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={6}
        fontWeight="bold"
        fill="#ffffff"
        pointerEvents="none"
      >
        {driverNumber}
      </text>

      {/* Tooltip */}
      {showTooltip && (
        <g className="car-marker-tooltip" role="tooltip" aria-label={`Tooltip for ${driverName}`}>
          <rect
            x={-tooltipWidth / 2}
            y={tooltipOffsetY}
            width={tooltipWidth}
            height={tooltipHeight}
            rx={4}
            fill="rgba(0, 0, 0, 0.85)"
            stroke={teamColor}
            strokeWidth={1}
          />
          <text
            x={0}
            y={tooltipOffsetY + 14}
            textAnchor="middle"
            fontSize={9}
            fontWeight="bold"
            fill="#ffffff"
          >
            {driverName}
          </text>
          <text
            x={0}
            y={tooltipOffsetY + 28}
            textAnchor="middle"
            fontSize={8}
            fill="#cccccc"
          >
            {speed != null ? `Speed: ${speed} km/h` : 'Speed: N/A'}
          </text>
          <text
            x={0}
            y={tooltipOffsetY + 42}
            textAnchor="middle"
            fontSize={8}
            fill="#cccccc"
          >
            {position != null ? `Position: P${position}` : 'Position: N/A'}
          </text>
          <text
            x={0}
            y={tooltipOffsetY + 56}
            textAnchor="middle"
            fontSize={8}
            fill="#cccccc"
          >
            {gapToLeader != null
              ? gapToLeader === 0
                ? 'Leader'
                : `Gap: +${gapToLeader.toFixed(3)}s`
              : 'Gap: N/A'}
          </text>
        </g>
      )}
    </g>
  );
}
