import { useCallback, useState, type ReactNode } from 'react';
import { usePanelLayoutStore } from '../../store/panelLayoutStore';
import { DashboardPanel } from './DashboardPanel';
import type { PanelConfig } from './types';
import './DashboardPanel.css';

interface PanelContentMap {
  [panelId: string]: ReactNode;
}

interface DashboardGridProps {
  /** Map of panel IDs to their content components */
  panelContent: PanelContentMap;
  /** Map of panel IDs to their loading state */
  panelLoading?: Record<string, boolean>;
  /** Map of panel IDs to skeleton variants */
  panelSkeletonVariants?: Record<string, 'default' | 'chart' | 'table'>;
}

/**
 * Responsive dashboard grid layout.
 * - Desktop (>=1200px): CSS grid with resizable, reorderable panels
 * - Tablet (768px-1199px): 2-column simplified grid
 * - Mobile (<768px): Single column with swipe/tab navigation
 */
export function DashboardGrid({
  panelContent,
  panelLoading = {},
  panelSkeletonVariants = {},
}: DashboardGridProps) {
  const { layout, reorderPanel, setActiveMobileTab } = usePanelLayoutStore();
  const [draggedPanel, setDraggedPanel] = useState<string | null>(null);
  const [dragOverPanel, setDragOverPanel] = useState<string | null>(null);

  const visiblePanels = layout.panels
    .filter((p) => p.visible)
    .sort((a, b) => a.order - b.order);

  const handleDragStart = useCallback((panelId: string) => {
    setDraggedPanel(panelId);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDraggedPanel(null);
    setDragOverPanel(null);
  }, []);

  const handleDragOver = useCallback(
    (e: React.DragEvent, panelId: string) => {
      e.preventDefault();
      if (panelId !== draggedPanel) {
        setDragOverPanel(panelId);
      }
    },
    [draggedPanel]
  );

  const handleDragLeave = useCallback(() => {
    setDragOverPanel(null);
  }, []);

  const handleDrop = useCallback(
    (targetPanelId: string) => {
      if (!draggedPanel || draggedPanel === targetPanelId) return;
      const targetPanel = visiblePanels.find((p) => p.id === targetPanelId);
      if (targetPanel) {
        reorderPanel(draggedPanel, targetPanel.order);
      }
      setDraggedPanel(null);
      setDragOverPanel(null);
    },
    [draggedPanel, reorderPanel, visiblePanels]
  );

  const handleMobileTabChange = useCallback(
    (index: number) => {
      setActiveMobileTab(index);
    },
    [setActiveMobileTab]
  );

  return (
    <div className="dashboard-grid-wrapper">
      {/* Desktop/Tablet grid layout */}
      <div className="dashboard-grid dashboard-grid--desktop">
        {visiblePanels.map((panel: PanelConfig) => (
          <div
            key={panel.id}
            className="dashboard-grid__cell"
            style={{ '--panel-width': panel.width } as React.CSSProperties}
          >
            <DashboardPanel
              id={panel.id}
              title={panel.title}
              collapsed={panel.collapsed}
              loading={panelLoading[panel.id] ?? false}
              skeletonVariant={panelSkeletonVariants[panel.id] ?? 'default'}
              dragOver={dragOverPanel === panel.id}
              onDragStart={() => handleDragStart(panel.id)}
              onDragEnd={handleDragEnd}
              onDrop={() => handleDrop(panel.id)}
              onDragOver={(e) => handleDragOver(e, panel.id)}
              onDragLeave={handleDragLeave}
            >
              {panelContent[panel.id] ?? <EmptyPanelContent title={panel.title} />}
            </DashboardPanel>
          </div>
        ))}
      </div>

      {/* Mobile tab/swipe layout */}
      <div className="dashboard-grid dashboard-grid--mobile">
        <div className="mobile-tab-bar" role="tablist" aria-label="Dashboard panels">
          {visiblePanels.map((panel, index) => (
            <button
              key={panel.id}
              role="tab"
              className={`mobile-tab ${index === layout.activeMobileTab ? 'mobile-tab--active' : ''}`}
              onClick={() => handleMobileTabChange(index)}
              aria-selected={index === layout.activeMobileTab}
              aria-controls={`mobile-panel-${panel.id}`}
            >
              {panel.title}
            </button>
          ))}
        </div>

        <MobileSwipeContainer
          panels={visiblePanels}
          activeIndex={layout.activeMobileTab}
          onIndexChange={handleMobileTabChange}
          panelContent={panelContent}
          panelLoading={panelLoading}
          panelSkeletonVariants={panelSkeletonVariants}
        />
      </div>
    </div>
  );
}

/**
 * Mobile swipe container supporting touch navigation between panels.
 */
function MobileSwipeContainer({
  panels,
  activeIndex,
  onIndexChange,
  panelContent,
  panelLoading,
  panelSkeletonVariants,
}: {
  panels: PanelConfig[];
  activeIndex: number;
  onIndexChange: (index: number) => void;
  panelContent: PanelContentMap;
  panelLoading: Record<string, boolean>;
  panelSkeletonVariants: Record<string, 'default' | 'chart' | 'table'>;
}) {
  const [touchStartX, setTouchStartX] = useState(0);
  const [touchDelta, setTouchDelta] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
    setIsSwiping(true);
    setTouchDelta(0);
  }, []);

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!isSwiping) return;
      const delta = e.touches[0].clientX - touchStartX;
      setTouchDelta(delta);
    },
    [isSwiping, touchStartX]
  );

  const handleTouchEnd = useCallback(() => {
    if (!isSwiping) return;
    setIsSwiping(false);

    const threshold = 50; // px to trigger swipe
    if (touchDelta > threshold && activeIndex > 0) {
      onIndexChange(activeIndex - 1);
    } else if (touchDelta < -threshold && activeIndex < panels.length - 1) {
      onIndexChange(activeIndex + 1);
    }
    setTouchDelta(0);
  }, [isSwiping, touchDelta, activeIndex, onIndexChange, panels.length]);

  const activePanel = panels[activeIndex];
  if (!activePanel) return null;

  return (
    <div
      className="mobile-swipe-container"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        transform: isSwiping ? `translateX(${touchDelta * 0.3}px)` : undefined,
        transition: isSwiping ? 'none' : 'transform 200ms ease',
      }}
    >
      <div
        id={`mobile-panel-${activePanel.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${activePanel.id}`}
        className="mobile-panel-content"
      >
        <DashboardPanel
          id={activePanel.id}
          title={activePanel.title}
          collapsed={activePanel.collapsed}
          loading={panelLoading[activePanel.id] ?? false}
          skeletonVariant={panelSkeletonVariants[activePanel.id] ?? 'default'}
          lazy={false}
        >
          {panelContent[activePanel.id] ?? <EmptyPanelContent title={activePanel.title} />}
        </DashboardPanel>
      </div>
    </div>
  );
}

function EmptyPanelContent({ title }: { title: string }) {
  return (
    <div className="panel-empty-state">
      <p>No data available for {title}</p>
    </div>
  );
}
