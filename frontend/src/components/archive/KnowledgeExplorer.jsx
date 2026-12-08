import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildArchiveItems } from './educationalAssets';
import useReducedMotion from './hooks/useReducedMotion';
import useSphereLayout from './hooks/useSphereLayout';
import useAssetPreloader from './hooks/useAssetPreloader';
import usePointerRotation from './hooks/usePointerRotation';
import useFlipTransition from './hooks/useFlipTransition';
import CinematicSplash from './CinematicSplash';
import CinematicIntro from './CinematicIntro';
import ArchiveGrid from './ArchiveGrid';
import ModuleLightbox from './ModuleLightbox';
import CinematicMenu from './CinematicMenu';
import SpatialCursor from './SpatialCursor';

const HEADLINE_WORDS = ['Knowledge', 'In', 'Every', 'Dimension.'];

/**
 * Sections 14–30 Full-Screen Cinematic 3D Knowledge Explorer:
 * Reproduces the exact Fibonacci 3D sphere, perspective camera, counter-rotating
 * Playfair Display headline at shared origin, pointer inertia, 16vh dolly,
 * depth wash, flat-grid toggle, FLIP lightbox, mask menu, and desktop cursor.
 */
export default function KnowledgeExplorer({
  documents = [],
  features = {},
  onNavigate,
  onSelectStudioTab,
  skipSequence = false,
}) {
  const reducedMotion = useReducedMotion();

  const referenceGeometryCount = useMemo(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const q = new URLSearchParams(window.location.search);
      return q.get('archiveMode') === 'reference21' ? 21 : 0;
    } catch {
      return 0;
    }
  }, []);

  const items = useMemo(
    () => buildArchiveItems({ documents, features, referenceGeometryCount }),
    [documents, features, referenceGeometryCount]
  );

  const stageRef = useRef(null);
  const worldRef = useRef(null);
  const headlineRef = useRef(null);
  const cardRefs = useRef([]);
  const plateRef = useRef(null);
  const closeBtnRef = useRef(null);
  const menuBtnRef = useRef(null);

  const [splashDone, setSplashDone] = useState(Boolean(skipSequence || import.meta?.env?.MODE === 'test'));
  const [introDone, setIntroDone] = useState(Boolean(skipSequence || import.meta?.env?.MODE === 'test'));
  const [gridView, setGridView] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDeep, setIsDeep] = useState(false);
  const [imgLoadedMap, setImgLoadedMap] = useState({});

  const { metrics, vectors, cardTransforms, recalcLayout } = useSphereLayout(items.length);
  const { resolvedUrls, emblemUrl, progress, allAssetsAttempted } = useAssetPreloader(items);

  const handleSplashDone = useCallback(() => setSplashDone(true), []);
  const handleIntroReveal = useCallback(() => {
    setIntroDone(true);
    window.requestAnimationFrame(() => recalcLayout(true));
  }, [recalcLayout]);

  const {
    focusedIndex,
    isLit,
    lightClosing,
    plateSrc,
    openModule,
    closeModule,
  } = useFlipTransition({
    plateRef,
    closeBtnRef,
    reducedMotion,
    onAfterOpen: () => {},
    onAfterClose: () => {},
  });

  const handleCardSelect = useCallback(
    (idx, sourceEl) => {
      if (!introDone || focusedIndex >= 0 || lightClosing) return;
      const item = items[idx];
      if (!item) return;
      openModule(idx, sourceEl, item, resolvedUrls[item.id] || item.thumbUrl);
    },
    [introDone, focusedIndex, lightClosing, items, openModule, resolvedUrls]
  );

  usePointerRotation({
    stageRef,
    worldRef,
    headlineRef,
    cardRefs,
    vectors,
    metrics,
    isRevealed: introDone,
    isGridView: gridView,
    isMenuOpen: menuOpen,
    isLit,
    focusedIndex,
    reducedMotion,
    active: true,
    onDeepChange: setIsDeep,
    onCardClick: handleCardSelect,
  });

  // Sync scoped body state classes cleanly and guarantee restoration on unmount
  useEffect(() => {
    const body = document.body;
    const root = document.documentElement;
    body.classList.add('archive-active');
    body.classList.toggle('archive-locked', !introDone);
    body.classList.toggle('archive-revealed', introDone);
    body.classList.toggle('archive-gridview', gridView);
    body.classList.toggle('archive-lit', isLit);
    body.classList.toggle('archive-menuopen', menuOpen);
    body.classList.toggle('archive-deep', isDeep);

    const shouldHideOverflow = !introDone || gridView || isLit || menuOpen;
    root.style.overflow = shouldHideOverflow ? 'hidden' : '';

    return () => {
      body.classList.remove(
        'archive-active',
        'archive-locked',
        'archive-revealed',
        'archive-gridview',
        'archive-lit',
        'archive-menuopen',
        'archive-deep'
      );
      root.style.overflow = '';
    };
  }, [introDone, gridView, isLit, menuOpen, isDeep]);

  // Reset scroll position neatly when entering explorer
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Global keyboard shortcuts (Escape + G for grid view)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isLit) {
          closeModule();
        } else if (menuOpen) {
          setMenuOpen(false);
        } else if (gridView) {
          setGridView(false);
        }
      } else if ((e.key === 'g' || e.key === 'G') && !menuOpen && !isLit && !e.metaKey && !e.ctrlKey) {
        if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
          setGridView((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLit, menuOpen, gridView, closeModule]);

  const handleOpenModuleRoute = (item) => {
    if (!item) return;
    closeModule();
    if (item.route === 'studio' && onSelectStudioTab) {
      onSelectStudioTab(item.studioTab || 'tutor');
    } else if (onNavigate) {
      onNavigate(item.route);
    }
  };

  const toggleGrid = () => {
    if (focusedIndex >= 0 || lightClosing) return;
    setGridView((v) => !v);
  };

  const toggleMenu = () => {
    if (focusedIndex >= 0 || lightClosing) return;
    setMenuOpen((m) => !m);
  };

  const stageInert = !introDone || gridView || isLit || menuOpen;
  const focusedItem = focusedIndex >= 0 ? items[focusedIndex] : null;

  return (
    <div className="archive-route-root" data-testid="knowledge-explorer">
      <div id="archive-scrolltrack" aria-hidden="true" />

      <div id="archive-stage" ref={stageRef} inert={Boolean(stageInert)} data-testid="archive-stage">
        <div id="archive-world" ref={worldRef} data-testid="archive-world">
          <div id="archive-orb" data-testid="archive-orb">
            {items.map((item, i) => {
              const src = resolvedUrls[item.id] || item.thumbUrl;
              const isIn = Boolean(imgLoadedMap[item.id]);
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[i] = el;
                  }}
                  className={`archive-card ${item.tall ? 'tall' : ''}`}
                  data-idx={i}
                  tabIndex={stageInert ? -1 : 0}
                  role="button"
                  aria-label={item.title}
                  style={{ transform: cardTransforms[i] || 'none' }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardSelect(i, e.currentTarget);
                    }
                  }}
                >
                  <figure>
                    <img
                      src={src}
                      alt={item.title}
                      draggable={false}
                      className={isIn ? 'in' : ''}
                      onLoad={() => setImgLoadedMap((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }))}
                    />
                  </figure>
                </div>
              );
            })}
          </div>

          <h1 id="archive-headline" ref={headlineRef} data-testid="archive-headline">
            <span className="inner" data-testid="archive-headline-inner">
              {HEADLINE_WORDS.map((word, i) => (
                <React.Fragment key={word}>
                  <span style={{ '--i': i }}>{word}</span>
                  {i < HEADLINE_WORDS.length - 1 ? ' ' : ''}
                </React.Fragment>
              ))}
            </span>
          </h1>
        </div>
      </div>

      <div className="archive-vig" aria-hidden="true" />

      <ArchiveGrid
        items={items}
        resolvedUrls={resolvedUrls}
        active={gridView}
        inert={!gridView || isLit || menuOpen}
        onSelect={handleCardSelect}
      />

      <header className="archive-chrome">
        <button
          type="button"
          className="archive-wordmark"
          onClick={() => {
            if (focusedIndex >= 0) return;
            if (menuOpen) setMenuOpen(false);
            if (gridView) {
              setGridView(false);
              window.scrollTo(0, 0);
            } else {
              onNavigate?.('overview');
            }
          }}
          aria-label="Workshop AI Overview"
        >
          Workshop<em> AI</em>
        </button>

        <div className="archive-header-actions">
          <button
            type="button"
            className="archive-workspace-pill"
            data-testid="archive-exit-overview"
            onClick={() => onNavigate?.('overview')}
          >
            Dashboard
          </button>

          <button
            ref={menuBtnRef}
            id="archive-menu-btn"
            type="button"
            className="archive-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="archive-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            data-testid="archive-menu-btn"
            onClick={toggleMenu}
          >
            <span className="archive-menu-label">Menu</span>
            <span className="archive-bars">
              <i />
              <i />
            </span>
          </button>
        </div>
      </header>

      <div className="archive-bio archive-chrome">
        <div className="archive-who">
          <img id="archive-avatar" src={emblemUrl} alt="Workshop AI Emblem" />
          <b>Knowledge Archive</b>
        </div>
        <p>
          Grounded notes, citation-verified Q&amp;A, 1–50 practice assessments, and spaced repetition arranged across a spatial index.
        </p>
      </div>

      <div className="archive-colophon archive-chrome">Ember Spatial · 2026</div>

      <button
        id="archive-grid-btn"
        type="button"
        className="archive-gridbtn"
        aria-label="Toggle grid view"
        aria-pressed={gridView}
        data-testid="archive-grid-btn"
        onClick={toggleGrid}
      >
        <b />
        <b />
        <b />
        <b />
      </button>

      <div className="archive-cue archive-chrome">
        <s />
        Drag to rotate
      </div>

      <CinematicMenu
        open={menuOpen}
        features={features}
        menuBtnRef={menuBtnRef}
        onClose={() => setMenuOpen(false)}
        onNavigate={(view) => onNavigate?.(view)}
        onOpenGrid={() => setGridView(true)}
      />

      <ModuleLightbox
        item={focusedItem}
        plateSrc={plateSrc}
        isOpen={isLit}
        plateRef={plateRef}
        closeBtnRef={closeBtnRef}
        onClose={closeModule}
        onOpenRoute={handleOpenModuleRoute}
      />

      {!skipSequence && !introDone && (
        <CinematicIntro
          active={splashDone}
          onReveal={handleIntroReveal}
        />
      )}

      {!skipSequence && (
        <CinematicSplash
          progress={progress}
          allAssetsAttempted={allAssetsAttempted}
          onComplete={handleSplashDone}
        />
      )}

      <SpatialCursor active={introDone} />
    </div>
  );
}
