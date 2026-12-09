import React from 'react';
import { ArrowRight } from 'lucide-react';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LayeredIllustration from './retro/LayeredIllustration';
import { HybridCard, PaperGlassButton } from './ui/PaperGlass';
import { ENABLED_STUDIO_MODULES } from '../config/enabledModules';

export default function LearningStudioView({
  activeDoc,
  analyticsData,
  onNavigate,
  onSelectStudioTab,
  retiredNotice = '',
  onDismissNotice,
}) {
  const modules = ENABLED_STUDIO_MODULES;
  const weakCount = analyticsData?.weak_topics?.length || 0;

  return (
    <div className="view-scroll" data-testid="learning-studio-hub">
      <div className="page-container">
        {retiredNotice && (
          <div className="info-banner" role="status" data-testid="retired-module-notice">
            <span>{retiredNotice}</span>
            {onDismissNotice && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onDismissNotice}>
                Dismiss
              </button>
            )}
          </div>
        )}

        <StudioEditorialBanner
          titlePrimary="Learning"
          titleAccent="Studio"
          description={
            activeDoc
              ? `Grounded in ${activeDoc.filename}${weakCount > 0 ? ` · ${weakCount} review focus areas ready` : ''}`
              : `Select any of the ${modules.length} active studio modules below to turn your notes into interactive active recall.`
          }
          illustration="lessons"
          compact
        />

        <div className="retro-studio-hub-grid">
          {modules.map((mod, mIdx) => {
            const Icon = mod.icon;
            const tints = ['default', 'blue', 'pink', 'yellow'];
            const tint = tints[mIdx % tints.length];
            const handleOpen = () => {
              if (mod.view === 'studio' && onSelectStudioTab) {
                onSelectStudioTab(mod.studioTab || 'tutor');
              } else {
                onNavigate?.(mod.id);
              }
            };
            return (
              <HybridCard
                key={mod.id}
                tint={tint}
                delay={Math.min(mIdx * 0.04, 0.25)}
                className="retro-studio-hub-card"
              >
                <div className="retro-hub-art-stage" aria-hidden="true">
                  <LayeredIllustration variant={mod.illustration} compact />
                </div>
                <div className="retro-hub-card-body">
                  <div className="retro-hub-card-head">
                    <span className="retro-hub-icon-pill" aria-hidden="true">
                      <Icon size={16} strokeWidth={2.2} />
                    </span>
                    <h2>{mod.title}</h2>
                  </div>
                  <p>{mod.description}</p>
                  <PaperGlassButton
                    size="sm"
                    variant="secondary"
                    className="retro-hub-card-cta"
                    onClick={handleOpen}
                  >
                    <span>{mod.cta}</span>
                    <ArrowRight size={14} />
                  </PaperGlassButton>
                </div>
              </HybridCard>
            );
          })}
        </div>
      </div>
    </div>
  );
}
