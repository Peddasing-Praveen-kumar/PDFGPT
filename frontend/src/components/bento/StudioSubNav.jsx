import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { DoodleButton } from '../ui/PaperGlass';
import { ENABLED_STUDIO_MODULES } from '../../config/enabledModules';

/**
 * Learning Studio Navigation Sidebar:
 * Renders ONLY the 6 active enabled modules cleanly from the centralized registry.
 */
export default function StudioSubNav({
  activeView,
  studioSubTab = 'tutor',
  onSelectView,
  onSelectStudioTab,
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <nav
      className={`studio-subnav retro-studio-sidebar ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Learning Studio module switcher"
      data-testid="studio-sidebar-nav"
    >
      <div className="studio-subnav-header">
        {!collapsed && <span className="studio-nav-group-label">Learning Studio</span>}
        <button
          type="button"
          className="retro-studio-collapse-btn"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand module rail' : 'Collapse module rail'}
          title={collapsed ? 'Expand labels' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
      </div>

      <div className="studio-subnav-divider" aria-hidden="true" />

      <div className="retro-studio-sidebar-list">
        <div className="studio-nav-group">
          {ENABLED_STUDIO_MODULES.map((tab) => {
            const Icon = tab.icon;
            const isStudioSub = tab.view === 'studio';
            const active = isStudioSub
              ? activeView === 'studio' && studioSubTab === tab.studioTab
              : activeView === tab.id;

            return (
              <DoodleButton
                key={tab.id}
                active={active}
                icon={Icon}
                className={cn(
                  'studio-subpill retro-studio-nav-item',
                  active && 'active',
                )}
                onClick={() => {
                  if (isStudioSub) {
                    onSelectStudioTab?.(tab.studioTab || 'tutor');
                  } else {
                    onSelectView(tab.id);
                  }
                }}
                aria-current={active ? 'page' : undefined}
                title={tab.label}
              >
                {!collapsed && <span className="nav-pill-content">{tab.label}</span>}
              </DoodleButton>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
