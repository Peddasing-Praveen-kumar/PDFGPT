import React, { useMemo, useState } from 'react';
import { useMotionPreferences } from './MotionPreferences';
import { HybridCard } from '../ui/PaperGlass';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toDayIndex(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // Convert JS Sun=0..Sat=6 to Mon=0..Sun=6
  return (d.getDay() + 6) % 7;
}

/**
 * WeeklyActivityChart — Ember orange-accented bar chart backed strictly by recorded
 * database timestamps (documents, quizzes, recovery sessions, conversations).
 * Zero fabricated data: shows resting baseline if 0 events exist.
 */
export default function WeeklyActivityChart({
  documents = [],
  analytics = null,
}) {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const disableAnim = effectiveMode === 'essential' || reducedMotion;

  const { buckets, maxVal, activeIdx, totalEvents } = useMemo(() => {
    const counts = DAY_LABELS.map((day) => ({
      day,
      docs: 0,
      quizzes: 0,
      recovery: 0,
      threads: 0,
      total: 0,
    }));

    (documents || []).forEach((d) => {
      const idx = toDayIndex(d.uploaded_at);
      if (idx !== null) {
        counts[idx].docs += 1;
        counts[idx].total += 1;
      }
    });
    (analytics?.recent_quizzes || []).forEach((q) => {
      const idx = toDayIndex(q.created_at);
      if (idx !== null) {
        counts[idx].quizzes += 1;
        counts[idx].total += 1;
      }
    });
    (analytics?.recent_recovery || []).forEach((r) => {
      const idx = toDayIndex(r.updated_at || r.created_at);
      if (idx !== null) {
        counts[idx].recovery += 1;
        counts[idx].total += 1;
      }
    });
    (analytics?.recent_conversations || []).forEach((c) => {
      const idx = toDayIndex(c.updated_at || c.created_at);
      if (idx !== null) {
        counts[idx].threads += 1;
        counts[idx].total += 1;
      }
    });

    const max = Math.max(0, ...counts.map((c) => c.total));
    const sum = counts.reduce((acc, c) => acc + c.total, 0);
    const todayIdx = (new Date().getDay() + 6) % 7;
    let peak = todayIdx;
    if (sum > 0) {
      let best = -1;
      counts.forEach((c, idx) => {
        if (c.total > best || (c.total === best && idx === todayIdx)) {
          best = c.total;
          peak = idx;
        }
      });
    }

    return { buckets: counts, maxVal: max, activeIdx: peak, totalEvents: sum };
  }, [documents, analytics]);

  return (
    <HybridCard as="section" interactive={false} delay={0.1} className="haven-card haven-chart-card" aria-label="Learning activity chart">
      <div className="haven-card-head">
        <div>
          <h2>Learning activity</h2>
          <p className="haven-card-sub font-sketch text-base">
            {totalEvents > 0
              ? `Weekly study activity across ${totalEvents} recorded item${totalEvents === 1 ? '' : 's'}`
              : 'Your weekly study performance (populates from uploads, chats, quizzes & plans)'}
          </p>
        </div>
        {hoveredIdx !== null && (
          <div className="haven-chart-tooltip mono-num" role="status">
            <strong>{buckets[hoveredIdx].day}:</strong> {buckets[hoveredIdx].total} recorded
            {buckets[hoveredIdx].total > 0 && (
              <span className="haven-tooltip-detail">
                {' '}
                ({buckets[hoveredIdx].docs} docs · {buckets[hoveredIdx].quizzes} quizzes ·{' '}
                {buckets[hoveredIdx].recovery} plans · {buckets[hoveredIdx].threads} chats)
              </span>
            )}
          </div>
        )}
      </div>

      <div className={`haven-bar-plot ${disableAnim ? 'no-anim' : ''}`} role="img" aria-label="Weekly recorded study activity bars">
        {/* Quiet Horizontal Gridlines */}
        <div className="haven-bar-gridlines" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>

        <div className="haven-bars-row">
          {buckets.map((b, idx) => {
            const isActive = idx === activeIdx;
            const heightPct =
              totalEvents === 0
                ? 10
                : b.total === 0
                  ? 12
                  : Math.max(24, Math.round((b.total / Math.max(1, maxVal)) * 100));
            return (
              <div
                key={b.day}
                className="haven-bar-col"
                tabIndex={0}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx((cur) => (cur === idx ? null : cur))}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx((cur) => (cur === idx ? null : cur))}
                aria-label={`${b.day}: ${b.total} recorded study items`}
              >
                <div className="haven-bar-track">
                  <div
                    className={`haven-bar-fill ${isActive ? 'active striped' : 'sage'} ${b.total === 0 ? 'empty' : ''}`}
                    style={{
                      height: `${heightPct}%`,
                      transitionDelay: disableAnim ? '0ms' : `${idx * 45}ms`,
                    }}
                  >
                    {hoveredIdx === idx && (
                      <span className="haven-bar-val mono-num">{b.total}</span>
                    )}
                  </div>
                </div>
                <span className={`haven-bar-day font-sketch text-sm ${isActive ? 'active font-bold text-black' : ''}`}>{b.day}</span>
              </div>
            );
          })}
        </div>
      </div>
    </HybridCard>
  );
}
