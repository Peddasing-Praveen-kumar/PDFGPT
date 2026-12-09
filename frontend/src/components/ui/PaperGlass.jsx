import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';
import { useMotionPreferences } from '@/components/spatial/MotionPreferences';

const IS_TEST_ENV =
  (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
  (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''));

const LOCAL_PAPER_NOISE_BG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.32'/%3E%3C/svg%3E\")";

/**
 * Adapted Uilora Paper Glass GlobalStyles helper (declarative Vite CSS parity).
 */
export function GlobalStyles() {
  return null;
}

/**
 * Authentic Uilora HybridCard:
 * White translucent glass (`bg-white/60 backdrop-blur-xl`), `3px` black outline,
 * rounded `3xl`, hard offset shadow, paper grain overlay (`pointer-events: none`),
 * and spring reveal with optional gentle hover lift/tilt (disabled on long reading/forms).
 */
export function HybridCard({
  as = 'div',
  children,
  className = '',
  delay = 0,
  interactive = true,
  tint = 'default',
  style,
  ...rest
}) {
  const { allowContinuousMotion, reducedMotion } = useMotionPreferences();
  const canAnimate = !IS_TEST_ENV && !reducedMotion && allowContinuousMotion;

  const tintClasses = {
    default: 'bg-white/65 dark:bg-slate-900/72',
    blue: 'bg-[#EFF6FF]/90 dark:bg-slate-900/78',
    pink: 'bg-[#FDF2F8]/90 dark:bg-slate-900/78',
    yellow: 'bg-[#FEFCE8]/92 dark:bg-slate-900/78',
    orange: 'bg-gradient-to-br from-[#FF8B2E] to-[#FF7918] text-black',
    glass: 'bg-white/60 dark:bg-slate-900/70',
  };

  const Component = as === 'button' ? motion.button : as === 'aside' ? motion.aside : as === 'section' ? motion.section : as === 'header' ? motion.header : motion.div;

  return (
    <Component
      initial={canAnimate ? { opacity: 0, y: 20 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={
        canAnimate
          ? { delay: Math.min(delay, 0.18), type: 'spring', stiffness: 280, damping: 24 }
          : { duration: 0 }
      }
      whileHover={
        canAnimate && interactive
          ? { y: -4, rotate: 0.5, boxShadow: '6px 6px 0px 0px rgba(0,0,0,1)' }
          : undefined
      }
      className={cn(
        'pg-hybrid-card relative overflow-hidden rounded-3xl border-[3px] border-black p-5 backdrop-blur-xl shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-[background-color,border-color,box-shadow]',
        tintClasses[tint] || tintClasses.default,
        className,
      )}
      style={style}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="pg-hybrid-grain pointer-events-none absolute inset-0 opacity-[0.035]"
        style={{ backgroundImage: LOCAL_PAPER_NOISE_BG }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </Component>
  );
}

/**
 * Authentic Uilora Sticker:
 * Draggable circular Paper Glass sticker with 2px black border, hard 2px shadow,
 * subtle initial rotation, drag constraints (-10..10), and 1.1 scale on drag.
 */
export function Sticker({ children, className = '', rotate = 0, label = '' }) {
  const { reducedMotion } = useMotionPreferences();
  const canDrag = !IS_TEST_ENV && !reducedMotion;

  return (
    <motion.div
      drag={canDrag}
      dragConstraints={{ left: -10, right: 10, top: -10, bottom: 10 }}
      whileDrag={canDrag ? { scale: 1.1 } : undefined}
      title={label || undefined}
      aria-hidden={!label}
      className={cn(
        'pg-sticker absolute z-20 flex items-center justify-center rounded-full border-2 border-black bg-white shadow-[2px_2px_0px_#000] select-none',
        canDrag ? 'cursor-grab active:cursor-grabbing' : '',
        className,
      )}
      style={{ rotate }}
      data-testid="paper-glass-sticker"
    >
      {children}
    </motion.div>
  );
}

/**
 * Authentic Uilora DoodleButton navigation pill.
 * Active state: black fill, white bold Fredoka text, accent icon highlight, hard 4px shadow.
 */
export const DoodleButton = React.forwardRef(function DoodleButton(
  { children, active = false, onClick, icon: Icon, iconNode = null, className = '', type = 'button', badge = null, ...rest },
  ref,
) {
  const { allowContinuousMotion, reducedMotion } = useMotionPreferences();
  const canAnimate = !IS_TEST_ENV && !reducedMotion && allowContinuousMotion;

  return (
    <motion.button
      ref={ref}
      type={type}
      onClick={onClick}
      whileTap={canAnimate ? { scale: 0.95 } : undefined}
      whileHover={canAnimate ? { scale: 1.02 } : undefined}
      className={cn(
        'pg-doodle-btn flex items-center gap-3 rounded-2xl border-[3px] px-3.5 py-2.5 font-sans font-bold transition-colors cursor-pointer',
        active
          ? 'is-active bg-black text-white border-black shadow-[4px_4px_0px_rgba(0,0,0,0.22)]'
          : 'border-transparent text-slate-700 hover:bg-white/65 hover:border-black/20 dark:text-slate-200 dark:hover:bg-slate-800/70',
        className,
      )}
      {...rest}
    >
      {Icon ? (
        <Icon
          className={cn(
            'w-5 h-5 shrink-0 stroke-[2.6px]',
            active ? 'text-[#FACC15]' : 'text-slate-500 dark:text-slate-400',
          )}
        />
      ) : (
        iconNode
      )}
      <span className="truncate">{children}</span>
      {badge}
    </motion.button>
  );
});

/**
 * Paper Glass Tactile Action Button (Type A Button per Section 21).
 */
export function PaperGlassButton({
  children,
  className = '',
  variant = 'secondary',
  size = 'md',
  icon = null,
  active = false,
  type = 'button',
  ...rest
}) {
  const { allowContinuousMotion, reducedMotion } = useMotionPreferences();
  const canAnimate = !IS_TEST_ENV && !reducedMotion && allowContinuousMotion;

  const variants = {
    primary: 'bg-[#FF7918] text-black hover:bg-[#FF8F36]',
    dark: 'bg-black text-white hover:bg-slate-900',
    secondary: active
      ? 'bg-black text-white'
      : 'bg-white/85 text-black hover:bg-white dark:bg-slate-800/90 dark:text-slate-50',
    yellow: 'bg-[#FACC15] text-black hover:bg-[#fde047]',
    blue: 'bg-[#60A5FA] text-black hover:bg-[#93c5fd]',
    pink: 'bg-[#F472B6] text-black hover:bg-[#f9a8d4]',
    ghost: 'bg-white/60 text-black hover:bg-white dark:bg-slate-800/60 dark:text-slate-100',
  };

  const sizes = {
    sm: 'min-h-9 py-1.5 px-3.5 text-sm rounded-xl border-[2.5px] shadow-[3px_3px_0px_#000]',
    md: 'min-h-10 py-2 px-4 text-sm rounded-2xl border-[3px] shadow-[3px_3px_0px_#000]',
    lg: 'min-h-11 py-2 px-5 text-base rounded-2xl border-[3px] shadow-[4px_4px_0px_#000]',
  };

  return (
    <motion.button
      type={type}
      whileTap={canAnimate && !rest.disabled ? { scale: 0.96, y: 1 } : undefined}
      whileHover={canAnimate && !rest.disabled ? { y: -1 } : undefined}
      className={cn(
        'pg-btn inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-2 border-black font-sans font-bold transition-[background-color,box-shadow,transform] active:translate-y-0.5 active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        sizes[size] || sizes.md,
        variants[variant] || variants.secondary,
        className,
      )}
      {...rest}
    >
      {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
      <span>{children}</span>
    </motion.button>
  );
}

/**
 * Recharts Custom SketchDot highlighting values > 75% max in #FACC15 yellow with 2px black ring.
 */
export function SketchDot(props) {
  const { cx, cy, payload, data = [] } = props || {};
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) return null;
  const maxVal = Math.max(0, ...data.map((d) => Number(d?.val ?? d?.value ?? 0)));
  const currentVal = Number(payload?.val ?? payload?.value ?? 0);
  const isHigh = maxVal > 0 && currentVal > maxVal * 0.75;

  return (
    <svg x={cx - 6} y={cy - 6} width={12} height={12} fill="white" viewBox="0 0 10 10" aria-hidden="true">
      <circle cx="5" cy="5" r="4" stroke="black" strokeWidth="2" fill={isHigh ? '#facc15' : 'white'} />
    </svg>
  );
}

/**
 * Authentic Uilora TimeToggle for real supported ranges.
 */
export function TimeToggle({ active, onChange, options = ['All', 'Recent'] }) {
  return (
    <div
      className="pg-time-toggle inline-flex gap-1.5 rounded-2xl border-[3px] border-black bg-white/75 p-1 backdrop-blur-md shadow-[3px_3px_0px_#000] dark:bg-slate-800/80"
      role="group"
      aria-label="Timeframe filter"
    >
      {options.map((opt) => {
        const isActive = active === opt;
        return (
          <button
            key={opt}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(opt)}
            className={cn(
              'rounded-xl px-3.5 py-1 font-sans text-sm font-bold transition-colors cursor-pointer',
              isActive
                ? 'is-active bg-black text-white dark:bg-[#FF7918] dark:text-black'
                : 'text-slate-700 hover:bg-black/5 dark:text-slate-200 dark:hover:bg-white/10',
            )}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

export function PaperGlassInput({ className = '', ...props }) {
  return (
    <input
      className={cn(
        'pg-input w-full rounded-2xl border-[2.5px] border-black bg-white/80 px-3.5 py-2.5 font-sans font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 backdrop-blur-md shadow-[2px_2px_0px_#000] focus:border-black focus:bg-white focus:shadow-[4px_4px_0px_#000] focus:outline-none dark:bg-slate-900/85 dark:text-slate-50 dark:border-slate-300',
        className,
      )}
      {...props}
    />
  );
}

export function PaperGlassSelect({ className = '', children, ...props }) {
  return (
    <select
      className={cn(
        'pg-select w-full rounded-2xl border-[2.5px] border-black bg-white/85 px-3.5 py-2.5 pr-9 font-sans font-semibold text-slate-900 backdrop-blur-md shadow-[2px_2px_0px_#000] focus:border-black focus:shadow-[4px_4px_0px_#000] focus:outline-none dark:bg-slate-900/90 dark:text-slate-50',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function PaperGlassNumberInput({ className = '', ...props }) {
  return (
    <input
      type="number"
      className={cn(
        'pg-number-input rounded-2xl border-[2.5px] border-black bg-white/85 px-3 py-2 font-sans font-bold text-slate-900 shadow-[2px_2px_0px_#000] focus:shadow-[4px_4px_0px_#000] focus:outline-none dark:bg-slate-900/90 dark:text-slate-50',
        className,
      )}
      {...props}
    />
  );
}

export function PaperGlassSearch({
  value,
  onChange,
  onFocus,
  onKeyDown,
  onClear,
  onOpenCommandPalette,
  placeholder = 'Search',
  inputProps = {},
  className = '',
}) {
  return (
    <div
      className={cn(
        'pg-search-capsule group flex h-10 items-center gap-2 rounded-2xl border-[2.5px] border-black bg-white/75 px-3 backdrop-blur-md shadow-[2px_2px_0px_#000] transition-all focus-within:bg-white focus-within:shadow-[4px_4px_0px_#000] dark:bg-slate-900/80',
        className,
      )}
    >
      <input
        type="search"
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent font-sans text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-500 outline-none dark:text-slate-100"
        {...inputProps}
      />
      {value && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-black bg-slate-100 text-black hover:bg-yellow-300"
        >
          <X size={11} />
        </button>
      )}
      {onOpenCommandPalette && (
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Search"
          title="Open command palette (Ctrl+K)"
          data-testid="command-palette-trigger"
          className="hide-compact rounded-lg border-2 border-black bg-[#FEFCE8] px-1.5 py-0.5 font-mono text-[11px] font-bold text-black shadow-[1px_1px_0px_#000] hover:bg-[#FACC15]"
        >
          ⌘K
        </button>
      )}
    </div>
  );
}

export function PaperGlassDialog({ open, children, className = '', ...rest }) {
  if (!open) return null;
  return (
    <div
      className={cn(
        'pg-dialog rounded-3xl border-[3px] border-black bg-white/92 p-6 backdrop-blur-2xl shadow-[6px_6px_0px_#000] dark:bg-slate-900/95',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/* Clean semantic aliases mapped per Section 6 specification */
export function PaperGlassAppShell({ children, className = '', ...rest }) {
  return (
    <div className={cn('pg-app-shell creative-app-shell', className)} {...rest}>
      {children}
    </div>
  );
}

export function PaperGlassToolbar({ children, className = '', ...rest }) {
  return (
    <header className={cn('pg-toolbar haven-top-utility retro-studio-toolbar', className)} {...rest}>
      {children}
    </header>
  );
}

export function PaperGlassHero({ children, className = '', interactive = false, ...rest }) {
  return (
    <HybridCard as="header" interactive={interactive} className={cn('pg-hero', className)} {...rest}>
      {children}
    </HybridCard>
  );
}

export function PaperGlassIllustration({ children, className = '', ...rest }) {
  return (
    <div className={cn('pg-illustration', className)} aria-hidden="true" {...rest}>
      {children}
    </div>
  );
}

export function PaperGlassChatComposer({ children, className = '', ...rest }) {
  return (
    <div
      className={cn(
        'pg-chat-composer rounded-3xl border-[3px] border-black bg-white/80 backdrop-blur-xl shadow-[4px_4px_0px_#000] dark:bg-slate-900/85',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function PaperGlassEvidenceToolbar({ children, className = '', collapsed = false, ...rest }) {
  return (
    <aside
      className={cn(
        'pg-evidence-toolbar rounded-3xl border-[3px] border-black bg-white/75 backdrop-blur-xl shadow-[4px_4px_0px_#000] dark:bg-slate-900/82',
        collapsed ? 'is-collapsed' : 'is-expanded',
        className,
      )}
      {...rest}
    >
      {children}
    </aside>
  );
}

export function PaperGlassLogin({ children, className = '', ...rest }) {
  return (
    <div className={cn('pg-login-wrap', className)} {...rest}>
      {children}
    </div>
  );
}

/* Re-export clean real-data wrappers so Uilora source imports never use demo/fictional Uilora Treasury/Worker data */
export function OverviewView(props) {
  return <div className="pg-overview-container">{props.children}</div>;
}

export function AnalyticsView(props) {
  return <div className="pg-analytics-container">{props.children}</div>;
}

export function SettingsView(props) {
  return <div className="pg-settings-container">{props.children}</div>;
}

export default HybridCard;
