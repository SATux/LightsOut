import './DashboardPanel.css';

interface SkeletonScreenProps {
  /** Height of the skeleton placeholder */
  height?: string;
  /** Number of skeleton lines to show */
  lines?: number;
  /** Variant: 'chart' renders a chart-like skeleton, 'table' renders row skeletons */
  variant?: 'default' | 'chart' | 'table';
}

/**
 * Skeleton screen component for loading states.
 * Renders animated placeholder shapes to reduce perceived loading time.
 */
export function SkeletonScreen({ height = '200px', lines = 3, variant = 'default' }: SkeletonScreenProps) {
  if (variant === 'chart') {
    return (
      <div className="skeleton-container" style={{ height }} aria-busy="true" aria-label="Loading chart">
        <div className="skeleton-chart">
          <div className="skeleton-bar" style={{ height: '60%' }} />
          <div className="skeleton-bar" style={{ height: '80%' }} />
          <div className="skeleton-bar" style={{ height: '45%' }} />
          <div className="skeleton-bar" style={{ height: '90%' }} />
          <div className="skeleton-bar" style={{ height: '55%' }} />
          <div className="skeleton-bar" style={{ height: '70%' }} />
          <div className="skeleton-bar" style={{ height: '40%' }} />
        </div>
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="skeleton-container" style={{ height }} aria-busy="true" aria-label="Loading table">
        <div className="skeleton-table">
          <div className="skeleton-row skeleton-row--header" />
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className="skeleton-row" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="skeleton-container" style={{ height }} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: lines }, (_, i) => (
        <div
          key={i}
          className="skeleton-line"
          style={{ width: i === lines - 1 ? '60%' : '100%' }}
        />
      ))}
    </div>
  );
}
