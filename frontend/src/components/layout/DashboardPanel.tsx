import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useLazyPanel } from '../../hooks/useLazyPanel';
import { usePanelLayoutStore } from '../../store/panelLayoutStore';
import { SkeletonScreen } from './SkeletonScreen';
import './DashboardPanel.css';

interface DashboardPanelProps {
  /** Unique identifier for this panel */
  id: string;
  /** Panel display title */
  title: string;
  /** Whether the panel is collapsed */
  collapsed: boolean;
  /** Panel children content */
  children: ReactNode;
  /** Whether to lazy load the panel content */
  lazy?: boolean;
  /** Loading state */
  loading?: boolean;
  /** Skeleton variant for loading state */
  skeletonVariant?: 'default' | 'chart' | 'table';
  /** Whether the panel is currently being dragged over */
  dragOver?: boolean;
  /** Drag start handler */
  onDragStart?: () => void;
  /** Drag end handler */
  onDragEnd?: () => void;
  /** Drop handler */
  onDrop?: () => void;
  /** Drag over handler */
  onDragOver?: (e: React.DragEvent) => void;
  /** Drag leave handler */
  onDragLeave?: () => void;
}

/**
 * A resizable, collapsible, reorderable dashboard panel.
 * Supports drag-and-drop reordering on desktop and lazy loading
 * for off-screen panels to improve initial load performance.
 */
export function DashboardPanel({
  id,
  title,
  collapsed,
  children,
  lazy = true,
  loading = false,
  skeletonVariant = 'default',
  dragOver = false,
  onDragStart,
  onDragEnd,
  onDrop,
  onDragOver,
  onDragLeave,
}: DashboardPanelProps) {
  const { togglePanel, resizePanel } = usePanelLayoutStore();
  const { ref: lazyRef, hasBeenVisible } = useLazyPanel();
  const panelRef = useRef<HTMLDivElement>(null);
  const [isResizing, setIsResizing] = useState(false);

  const handleToggleCollapse = useCallback(() => {
    togglePanel(id);
  }, [id, togglePanel]);

  const handleResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsResizing(true);

      const startX = e.clientX;
      const panel = panelRef.current;
      if (!panel) return;

      const parentWidth = panel.parentElement?.clientWidth ?? 1;
      const startWidth = panel.clientWidth;

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const deltaX = moveEvent.clientX - startX;
        const newWidth = startWidth + deltaX;
        const colWidth = parentWidth / 12;
        const newCols = Math.round(newWidth / colWidth);
        resizePanel(id, newCols);
      };

      const handleMouseUp = () => {
        setIsResizing(false);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [id, resizePanel]
  );

  const shouldRenderContent = !lazy || hasBeenVisible;

  return (
    <div
      ref={panelRef}
      className={`dashboard-panel ${collapsed ? 'dashboard-panel--collapsed' : ''} ${dragOver ? 'dashboard-panel--drag-over' : ''} ${isResizing ? 'dashboard-panel--resizing' : ''}`}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      aria-label={`${title} panel`}
      role="region"
    >
      <div className="dashboard-panel__header">
        <button
          className="dashboard-panel__drag-handle"
          aria-label={`Drag to reorder ${title} panel`}
          tabIndex={-1}
        >
          <span aria-hidden="true">⋮⋮</span>
        </button>
        <h3 className="dashboard-panel__title">{title}</h3>
        <button
          className="dashboard-panel__collapse-btn"
          onClick={handleToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? `Expand ${title} panel` : `Collapse ${title} panel`}
        >
          <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>
        </button>
      </div>

      {!collapsed && (
        <div className="dashboard-panel__content" ref={lazyRef}>
          {loading ? (
            <SkeletonScreen variant={skeletonVariant} height="180px" />
          ) : shouldRenderContent ? (
            children
          ) : (
            <SkeletonScreen variant={skeletonVariant} height="180px" />
          )}
        </div>
      )}

      {!collapsed && (
        <div
          className="dashboard-panel__resize-handle"
          onMouseDown={handleResizeStart}
          aria-hidden="true"
          title="Drag to resize"
        />
      )}
    </div>
  );
}
