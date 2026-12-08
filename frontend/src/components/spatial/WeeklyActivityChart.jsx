import React, { useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMotionPreferences } from './MotionPreferences';
import { HybridCard } from '../ui/PaperGlass';

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const IS_TEST_ENV =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.MODE === 'test';

function toDayIndex(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return (d.getDay() + 6) % 7;
}

/**
 * Stable Recharts bar shape driven by Framer Motion spring entrance (stiffness 180, damping 20).
 * Keyed strictly by entrance epoch + day index so tooltips and hovers never replay entrance bounce.
 */
function AnimatedWeeklyBar({ x, y, width, height, payload, index, fill, epoch, disableAnim }) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width)) return null;
  const val = Number(payload?.total || 0);
  const clampedH = val > 0 ? Math.max(8, Number(height) || 0) : 0;
  const bottomY = (Number(y) || 0) + (Number(height) || 0);
  const topY = bottomY - clampedH;

  if (val <= 0 || clampedH <= 0) {
    return (
      <rect
        x={x}
        y={bottomY - 4}
        width={Math.max(8, width)}
        height={4}
        rx={2}
        ry={2}
        fill="rgba(148, 163, 184, 0.35)"
        data-bar-day={payload?.day}
        data-bar-value={0}
      />
    );
  }

  if (disableAnim) {
    return (
      <rect
        x={x}
        y={topY}
        width={Math.max(8, width)}
        height={clampedH}
        rx={8}
        ry={8}
        fill={fill}
        stroke="#000000"
        strokeWidth={2}
        data-bar-day={payload?.day}
        data-bar-value={val}
      />
    );
  }

  return (
    <motion.rect
      key={`${payload?.day}-${epoch}`}
      x={x}
      y={topY}
      width={Math.max(8, width)}
      height={clampedH}
      rx={8}
      ry={8}
      fill={fill}
      stroke="#000000"
      strokeWidth={2}
      style={{ transformBox: 'fill-box', transformOrigin: 'center bottom' }}
      initial={{ scaleY: 0, opacity: 0.35 }}
      animate={{ scaleY: 1, opacity: 1 }}
      transition={{
        type: 'spring',
        stiffness: 180,
        damping: 20,
        mass: 0.9,
        delay: index * 0.08,
      }}
      data-bar-day={payload?.day}
      data-bar-value={val}
    />
  );
}

function WeeklyTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="haven-chart-tooltip mono-num" role="status">
      <strong>{d.day}:</strong> {d.total} recorded
      {d.total > 0 && (
        <span className="haven-tooltip-detail">
          {' '}
          ({d.docs} docs · {d.quizzes} quizzes · {d.recovery} plans · {d.threads} chats)
        </span>
      )}
    </div>
  );
}

/**
 * WeeklyActivityChart — Recharts + Framer Motion weekly activity bars backed strictly by
 * recorded database timestamps (documents, quizzes, recovery sessions, conversations).
 */
export default function WeeklyActivityChart({
  documents = [],
  analytics = null,
}) {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const disableAnim = IS_TEST_ENV || effectiveMode === 'essential' || reducedMotion;

  const { buckets, maxVal, activeIdx, totalEvents, signature } = useMemo(() => {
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

    return {
      buckets: counts,
      maxVal: max,
      activeIdx: peak,
      totalEvents: sum,
      signature: counts.map((c) => c.total).join(','),
    };
  }, [documents, analytics]);

  const epochRef = useRef({ sig: signature, count: 1 });
  if (epochRef.current.sig !== signature) {
    epochRef.current = { sig: signature, count: epochRef.current.count + 1 };
  }
  const epoch = epochRef.current.count;

  return (
    <HybridCard as="section" interactive={false} delay={0.08} className="haven-card haven-chart-card" aria-label="Learning activity chart">
      <div className="haven-card-head">
        <div>
          <h2>Learning activity</h2>
          <p className="haven-card-sub">
            {totalEvents > 0
              ? `Weekly study activity across ${totalEvents} recorded item${totalEvents === 1 ? '' : 's'}`
              : 'Your weekly study performance (populates from uploads, chats, quizzes & plans)'}
          </p>
        </div>
      </div>

      <motion.div
        className={`haven-recharts-wrap ${disableAnim ? 'no-anim' : ''}`}
        role="img"
        aria-label="Weekly recorded study activity bars"
        initial={disableAnim ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <ResponsiveContainer width="100%" height={218} initialDimension={{ width: 480, height: 218 }}>
          <BarChart data={buckets} margin={{ top: 14, right: 8, left: 8, bottom: 2 }}>
            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="day"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fontWeight: 600, fill: 'var(--text-secondary)' }}
            />
            <YAxis hide domain={[0, Math.max(1, maxVal)]} />
            <Tooltip
              cursor={{ fill: 'rgba(255, 121, 24, 0.08)' }}
              content={<WeeklyTooltip />}
            />
            <Bar
              dataKey="total"
              isAnimationActive={false}
              barSize={32}
              shape={<AnimatedWeeklyBar epoch={epoch} disableAnim={disableAnim} />}
            >
              {buckets.map((b, idx) => (
                <Cell
                  key={b.day}
                  fill={idx === activeIdx && b.total > 0 ? '#FF7918' : b.total > 0 ? '#FDBA74' : '#CBD5E1'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </motion.div>
    </HybridCard>
  );
}
