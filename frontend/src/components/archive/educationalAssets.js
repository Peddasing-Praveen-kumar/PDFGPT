/**
 * Original Educational Artwork & Authorized Module Registry for Workshop AI — Knowledge Archive.
 * Zero wildlife photos, zero external unverified image URLs, zero fake routes:
 * every card maps directly to an authentic Workshop AI module or authorized user document.
 */

const MOTIFS = [
  'collection',
  'notebook',
  'computer',
  'quiz',
  'flashcards',
  'mindmap',
  'sculpture',
  'timeline',
  'waveform',
  'diagrams',
  'analytics',
  'evidence',
  'research',
  'progress',
  'portrait',
];

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function motifArtworkPaths(motif, idx, isLight = false) {
  const accent = isLight ? (idx % 2 === 0 ? '#F97316' : '#EA580C') : idx % 2 === 0 ? '#F97316' : '#FFB86B';
  const strokePrimary = isLight ? '#1C1917' : '#F4F2EF';
  const strokeMuted = isLight ? '#78716C' : '#8C8783';
  const cardBg = isLight ? '#FFFFFF' : '#0B0B0B';
  const cardBgAlt = isLight ? '#FFF8F0' : '#111111';
  const cardBgSoft = isLight ? '#FFEDD5' : '#18120C';
  const softLine = isLight ? 'rgba(28, 25, 23, 0.22)' : 'rgba(244, 242, 239, 0.34)';
  const faintFill = isLight ? 'rgba(28, 25, 23, 0.10)' : 'rgba(244, 242, 239, 0.16)';
  switch (motif) {
    case 'collection':
      return `
        <g transform="translate(260 175)">
          <rect x="-120" y="-82" width="144" height="176" rx="6" fill="${cardBgAlt}" stroke="${strokePrimary}" stroke-opacity="0.28"/>
          <rect x="-56" y="-96" width="144" height="176" rx="6" fill="${cardBg}" stroke="${accent}" stroke-width="2" stroke-opacity="0.88"/>
          <line x1="-28" y1="-48" x2="54" y2="-48" stroke="${strokePrimary}" stroke-opacity="0.78" stroke-width="2.2"/>
          <line x1="-28" y1="-22" x2="38" y2="-22" stroke="${strokeMuted}" stroke-width="1.6"/>
          <circle cx="38" cy="34" r="24" fill="${cardBgSoft}" stroke="${accent}" stroke-width="2.2"/>
          <circle cx="38" cy="34" r="7" fill="${accent}"/>
        </g>`;
    case 'notebook':
      return `
        <g transform="translate(260 185)">
          <rect x="-132" y="-96" width="264" height="192" rx="6" fill="${cardBg}" stroke="${softLine}" stroke-width="1.6"/>
          <line x1="-18" y1="-96" x2="-18" y2="96" stroke="${accent}" stroke-width="1.8"/>
          <line x1="-98" y1="-44" x2="-40" y2="-44" stroke="${strokePrimary}" stroke-opacity="0.75" stroke-width="2"/>
          <line x1="-98" y1="-16" x2="-46" y2="-16" stroke="${strokeMuted}" stroke-width="1.5"/>
          <line x1="12" y1="-44" x2="98" y2="-44" stroke="${strokePrimary}" stroke-opacity="0.88" stroke-width="2"/>
          <line x1="12" y1="-16" x2="86" y2="-16" stroke="${strokeMuted}" stroke-width="1.5"/>
          <line x1="12" y1="12" x2="72" y2="12" stroke="${strokeMuted}" stroke-width="1.5"/>
          <circle cx="76" cy="52" r="14" fill="${cardBgSoft}" stroke="${accent}" stroke-width="1.8"/>
        </g>`;
    case 'computer':
      return `
        <g transform="translate(260 182)">
          <rect x="-152" y="-96" width="304" height="186" rx="8" fill="${cardBg}" stroke="${softLine}" stroke-width="1.6"/>
          <line x1="-152" y1="-64" x2="152" y2="-64" stroke="${softLine}"/>
          <circle cx="-132" cy="-80" r="3.5" fill="${accent}"/>
          <rect x="-126" y="-40" width="164" height="14" rx="3" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-opacity="0.8"/>
          <rect x="-126" y="-12" width="132" height="10" rx="2" fill="${faintFill}"/>
          <rect x="-126" y="10" width="188" height="10" rx="2" fill="${faintFill}"/>
          <rect x="64" y="-40" width="66" height="92" rx="4" fill="${cardBgAlt}" stroke="${softLine}"/>
        </g>`;
    case 'quiz':
      return `
        <g transform="translate(260 182)">
          <rect x="-136" y="-90" width="124" height="78" rx="6" fill="${cardBgAlt}" stroke="${softLine}"/>
          <rect x="12" y="-90" width="124" height="78" rx="6" fill="${cardBgSoft}" stroke="${accent}" stroke-width="2"/>
          <rect x="-136" y="10" width="124" height="78" rx="6" fill="${cardBgAlt}" stroke="${softLine}"/>
          <rect x="12" y="10" width="124" height="78" rx="6" fill="${cardBgAlt}" stroke="${softLine}"/>
          <path d="M58 -52 L70 -40 L94 -64" fill="none" stroke="${accent}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`;
    case 'flashcards':
      return `
        <g transform="translate(260 185)">
          <rect x="-112" y="-76" width="224" height="144" rx="8" transform="rotate(-7)" fill="${cardBgAlt}" stroke="${softLine}"/>
          <rect x="-112" y="-76" width="224" height="144" rx="8" transform="rotate(4)" fill="${cardBg}" stroke="${softLine}"/>
          <rect x="-106" y="-70" width="212" height="138" rx="8" fill="${cardBg}" stroke="${accent}" stroke-width="2"/>
          <line x1="-68" y1="-14" x2="68" y2="-14" stroke="${strokePrimary}" stroke-width="2.2" stroke-opacity="0.84"/>
          <line x1="-42" y1="16" x2="42" y2="16" stroke="${accent}" stroke-width="2.4"/>
        </g>`;
    case 'mindmap':
      return `
        <g transform="translate(260 182)">
          <line x1="0" y1="0" x2="-112" y2="-68" stroke="${softLine}" stroke-width="1.6"/>
          <line x1="0" y1="0" x2="118" y2="-56" stroke="${accent}" stroke-width="2"/>
          <line x1="0" y1="0" x2="-96" y2="72" stroke="${softLine}" stroke-width="1.6"/>
          <line x1="0" y1="0" x2="108" y2="66" stroke="${softLine}" stroke-width="1.6"/>
          <circle cx="0" cy="0" r="28" fill="${cardBgSoft}" stroke="${accent}" stroke-width="2.4"/>
          <circle cx="-112" cy="-68" r="16" fill="${cardBg}" stroke="${strokePrimary}" stroke-opacity="0.55" stroke-width="1.5"/>
          <circle cx="118" cy="-56" r="18" fill="${cardBg}" stroke="${accent}" stroke-width="2"/>
          <circle cx="-96" cy="72" r="15" fill="${cardBg}" stroke="${strokePrimary}" stroke-opacity="0.55" stroke-width="1.5"/>
          <circle cx="108" cy="66" r="15" fill="${cardBg}" stroke="${strokePrimary}" stroke-opacity="0.55" stroke-width="1.5"/>
        </g>`;
    case 'waveform':
      return `
        <g transform="translate(260 184)">
          <circle cx="0" cy="0" r="66" fill="none" stroke="${accent}" stroke-width="2" stroke-opacity="0.85"/>
          <circle cx="0" cy="0" r="46" fill="${cardBgSoft}" stroke="${softLine}"/>
          ${[-110, -90, -70, 70, 90, 110]
            .map(
              (x, k) =>
                `<line x1="${x}" y1="${-22 - (k % 3) * 14}" x2="${x}" y2="${22 + (k % 3) * 14}" stroke="${k % 2 ? accent : strokePrimary}" stroke-width="2.4" stroke-linecap="round"/>`
            )
            .join('')}
        </g>`;
    case 'analytics':
      return `
        <g transform="translate(260 220)">
          <line x1="-130" y1="36" x2="130" y2="36" stroke="${softLine}"/>
          <rect x="-112" y="-24" width="28" height="60" rx="3" fill="${faintFill}"/>
          <rect x="-62" y="-58" width="28" height="94" rx="3" fill="${faintFill}" stroke="${softLine}"/>
          <rect x="-12" y="-110" width="28" height="146" rx="3" fill="${accent}"/>
          <rect x="38" y="-76" width="28" height="112" rx="3" fill="${faintFill}" stroke="${softLine}"/>
          <rect x="88" y="-44" width="28" height="80" rx="3" fill="${faintFill}"/>
        </g>`;
    case 'timeline':
      return `
        <g transform="translate(260 182)">
          <line x1="-130" y1="0" x2="130" y2="0" stroke="${softLine}" stroke-width="1.8"/>
          <line x1="-130" y1="0" x2="40" y2="0" stroke="${accent}" stroke-width="2.8"/>
          <circle cx="-110" cy="0" r="14" fill="${cardBgSoft}" stroke="${accent}" stroke-width="2"/>
          <circle cx="-35" cy="0" r="16" fill="${cardBg}" stroke="${accent}" stroke-width="2"/>
          <circle cx="40" cy="0" r="18" fill="${accent}"/>
          <circle cx="112" cy="0" r="12" fill="${cardBg}" stroke="${softLine}" stroke-width="1.8"/>
        </g>`;
    case 'diagrams':
      return `
        <g transform="translate(260 182)">
          <rect x="-140" y="-70" width="90" height="58" rx="6" fill="${cardBg}" stroke="${strokePrimary}" stroke-opacity="0.45"/>
          <rect x="50" y="-70" width="90" height="58" rx="6" fill="${cardBgSoft}" stroke="${accent}" stroke-width="2"/>
          <rect x="-45" y="24" width="90" height="58" rx="6" fill="${cardBg}" stroke="${softLine}"/>
          <path d="M-50 -41 L50 -41 M95 -12 L0 24 M-95 -12 L0 24" fill="none" stroke="${accent}" stroke-width="1.8" stroke-dasharray="4 4"/>
        </g>`;
    case 'progress':
      return `
        <g transform="translate(260 184)">
          <circle cx="0" cy="0" r="78" fill="none" stroke="${faintFill}" stroke-width="9"/>
          <circle cx="0" cy="0" r="78" fill="none" stroke="${accent}" stroke-width="9" stroke-dasharray="330 490" transform="rotate(-90)"/>
          <circle cx="0" cy="0" r="46" fill="none" stroke="${softLine}" stroke-width="1.5"/>
          <circle cx="0" cy="0" r="10" fill="${accent}"/>
        </g>`;
    case 'evidence':
      return `
        <g transform="translate(260 182)">
          <rect x="-126" y="-88" width="252" height="176" rx="8" fill="${cardBg}" stroke="${softLine}"/>
          <path d="M-86 -28 L-68 -10 L-36 -42" fill="none" stroke="${accent}" stroke-width="2.8" stroke-linecap="round"/>
          <line x1="-10" y1="-26" x2="88" y2="-26" stroke="${strokePrimary}" stroke-width="2" stroke-opacity="0.78"/>
          <rect x="-86" y="18" width="174" height="34" rx="6" fill="${cardBgSoft}" stroke="${accent}" stroke-opacity="0.72"/>
        </g>`;
    case 'research':
      return `
        <g transform="translate(260 182)">
          <circle cx="-18" cy="-12" r="56" fill="${cardBgSoft}" stroke="${accent}" stroke-width="2.4"/>
          <circle cx="-18" cy="-12" r="24" fill="${cardBg}" stroke="${softLine}" stroke-width="1.5"/>
          <line x1="22" y1="28" x2="84" y2="84" stroke="${accent}" stroke-width="3.8" stroke-linecap="round"/>
          <line x1="-130" y1="-64" x2="-92" y2="-64" stroke="${softLine}" stroke-width="2"/>
          <line x1="-130" y1="42" x2="-96" y2="42" stroke="${softLine}" stroke-width="2"/>
        </g>`;
    case 'portrait':
      return `
        <g transform="translate(260 230)">
          <rect x="-110" y="-154" width="220" height="308" rx="6" fill="${cardBg}" stroke="${softLine}"/>
          <circle cx="0" cy="-26" r="56" fill="${cardBgSoft}" stroke="${accent}" stroke-width="2"/>
          <circle cx="0" cy="-26" r="24" fill="${accent}" fill-opacity="0.92"/>
          <line x1="-68" y1="68" x2="68" y2="68" stroke="${strokePrimary}" stroke-opacity="0.78" stroke-width="1.8"/>
          <line x1="-46" y1="94" x2="46" y2="94" stroke="${strokeMuted}" stroke-width="1.5"/>
        </g>`;
    default:
      return `
        <g transform="translate(260 184)">
          <circle cx="0" cy="0" r="88" fill="none" stroke="${softLine}" stroke-width="1.4"/>
          <ellipse cx="0" cy="0" rx="118" ry="42" transform="rotate(-24)" fill="none" stroke="${accent}" stroke-width="2"/>
          <ellipse cx="0" cy="0" rx="118" ry="42" transform="rotate(24)" fill="none" stroke="${strokePrimary}" stroke-opacity="0.48" stroke-width="1.4"/>
          <circle cx="0" cy="0" r="26" fill="${accent}" fill-opacity="0.94"/>
        </g>`;
  }
}

export function createEditorialSvgDataUrl({
  title = '',
  tag = '',
  motif = 'sculpture',
  tall = false,
  index = 0,
  theme = 'dark',
}) {
  const isLight = theme === 'light';
  const width = tall ? 520 : 540;
  const height = tall ? 650 : 360;
  const cy = tall ? 290 : 164;
  // Crisp warm-ivory-to-slate/obsidian contrast plates so cards stand out clearly over #FAF4EC parchment
  const useSlatePlate = index % 3 === 1;
  const gradStops = !isLight || useSlatePlate
    ? `<stop offset="0%" stop-color="#1E293B"/>
       <stop offset="65%" stop-color="#0F172A"/>
       <stop offset="100%" stop-color="#090D16"/>`
    : `<stop offset="0%" stop-color="#FFFFFF"/>
       <stop offset="60%" stop-color="#FFF7ED"/>
       <stop offset="100%" stop-color="#FDE6C4"/>`;
  const effectiveIsLight = isLight && !useSlatePlate;
  const frameStroke = effectiveIsLight ? 'rgba(15,23,42,0.28)' : 'rgba(255,184,107,0.42)';
  const safeTitle = escapeXml(String(title || '').slice(0, 30));
  const safeTag = escapeXml(String(tag || '').slice(0, 34));
  const titleFill = effectiveIsLight ? '#0F172A' : '#FFF8EE';
  const tagFill = effectiveIsLight ? '#9A3412' : '#FDBA74';
  const footerBg = effectiveIsLight ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.86)';
  const labelFooter = safeTitle
    ? `<rect x="18" y="${height - 86}" width="${width - 36}" height="68" rx="10" fill="${footerBg}" stroke="${frameStroke}" stroke-width="1.5"/>
       <text x="34" y="${height - 54}" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="${tagFill}">${safeTag}</text>
       <text x="34" y="${height - 30}" font-family="Playfair Display, Georgia, serif" font-size="22" font-weight="600" fill="${titleFill}">${safeTitle}</text>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <radialGradient id="g${index}" cx="50%" cy="42%" r="62%">
        ${gradStops}
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" rx="10" fill="url(#g${index})"/>
    <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="10" fill="none" stroke="${frameStroke}" stroke-width="2"/>
    <g transform="translate(${width / 2 - 260} ${cy - 182})">
      ${motifArtworkPaths(motif, index, effectiveIsLight)}
    </g>
    ${labelFooter}
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const CORE_ARCHIVE_MODULES = [
  {
    id: 'archive_overview',
    route: 'overview',
    title: 'Workshop Overview',
    category: 'Workspace Metrics · Active Readiness',
    note: 'Real document counts, indexed passage coverage, quiz accuracy histograms, SM-2 recall totals, and recommended study priorities in a quiet spatial overview.',
    motif: 'collection',
  },
  {
    id: 'archive_documents',
    route: 'documents',
    title: 'Document Library',
    category: 'PDF & TXT Indexing · Passage Inspector',
    note: 'Upload PDFs, TXT handouts, or pasted workshop notes with SHA-256 deduplication, multi-document filtering, and passage-level citation inspection.',
    motif: 'notebook',
  },
  {
    id: 'archive_chat',
    route: 'chat',
    title: 'AI Chat & Evidence',
    category: 'Hybrid FAISS + BM25 + Reranker',
    note: 'Grounded question answering with clickable verbatim source citations, follow-up conversation memory, voice input, and real-time response streaming.',
    motif: 'computer',
  },
  {
    id: 'archive_quiz',
    route: 'quiz',
    title: 'Smart Quiz Lab',
    category: 'Practice & Exam Assessment (1–50)',
    note: 'Generate 1 to 50 note-grounded questions across MCQ, Multi-Select, True/False, Fill-Blank, Short Answer, Scenario, and Code modes with scoring.',
    motif: 'quiz',
  },
  {
    id: 'archive_flashcards',
    route: 'flashcards',
    title: 'SM-2 Flashcards',
    category: 'Active Recall & Spaced Repetition (1–100)',
    note: 'Interactive CSS 3D flashcard stacks scheduled by SuperMemo-2 recall intervals across Core Concepts, Definitions, Scenario, Code, and Exam Trap styles.',
    motif: 'flashcards',
  },
  {
    id: 'archive_mindmap',
    route: 'mindmap',
    title: 'Concept Mind Maps',
    category: 'Hierarchical Dependency Topology',
    note: 'Interactive node-edge knowledge maps extracted directly from indexed workshop manuals for rapid conceptual traversal.',
    motif: 'mindmap',
  },
  {
    id: 'archive_recovery',
    route: 'recovery',
    title: 'Workshop Recovery',
    category: 'Structured Catch-Up Milestones',
    note: 'Personalized 5–60 minute step-by-step recovery roadmaps with verified citations, practical exercises, and completion progress tracking.',
    motif: 'timeline',
  },
  {
    id: 'archive_voice',
    route: 'voice_tutor',
    title: 'Live Voice Tutor',
    category: 'Half-Duplex Speech & Whisper Audio',
    note: 'Dedicated interactive voice tutoring chamber combining push-to-talk transcription, audio playback controls, and grounded answers.',
    motif: 'waveform',
  },
  {
    id: 'archive_lessons',
    route: 'lessons',
    title: 'Visual Lessons',
    category: 'Step-Synchronized Concept Studio',
    note: 'Narrated interactive walkthroughs and interactive system state simulations including OS Deadlock resolution and TCP 3-Way Handshake stepping.',
    motif: 'diagrams',
  },
  {
    id: 'archive_tutor',
    route: 'studio',
    studioTab: 'tutor',
    title: 'AI Tutor & Exam Coach',
    category: 'Guided Exam Preparation & Readiness',
    note: 'Focused exam coaching grounded in active workshop handouts with targeted weak-topic remediation.',
    motif: 'progress',
  },
  {
    id: 'archive_notes',
    route: 'studio',
    studioTab: 'notes',
    title: 'Study Notes & Whiteboard',
    category: 'Audio Briefings & Revision Sheets',
    note: 'Structured study notes, quick-revision sheets, audio briefings, and an interactive visual whiteboard.',
    motif: 'notebook',
  },
  {
    id: 'archive_labs',
    route: 'labs',
    featureFlag: 'concept_labs',
    title: 'Concept Labs',
    category: 'Deterministic Technical Simulators',
    note: 'Interactive engineering simulations and mathematical plot sandboxes backed directly by workspace materials.',
    motif: 'sculpture',
  },
  {
    id: 'archive_analytics',
    route: 'analytics',
    title: 'Learning Analytics',
    category: 'Measured Performance & Weekly Activity',
    note: 'Real performance breakdown across topics, assessment accuracy trends, and actionable next revision targets.',
    motif: 'analytics',
  },
  {
    id: 'archive_eval',
    route: 'eval',
    title: 'RAG Evaluation Lab',
    category: 'Retrieval Recall & Grounding Benchmark',
    note: 'Measure Hybrid RRF + Reranker retrieval accuracy, MRR, citation precision, and benchmark latency.',
    motif: 'evidence',
  },
  {
    id: 'archive_research',
    route: 'research',
    featureFlag: 'public_research',
    title: 'Research & Glossary',
    category: 'Note-First Definitions & OpenAlex DOI',
    note: 'Strict separation between your local workshop glossary lookups and external OpenAlex scholarly literature records.',
    motif: 'research',
  },
  {
    id: 'archive_diagnostics',
    route: 'diagnostics',
    title: 'API Diagnostics',
    category: 'Provider Health & Model Selection',
    note: 'Live backend connectivity verification, Groq model selection, and active RAG subsystem status telemetry.',
    motif: 'computer',
  },
];

/**
 * Builds authorized Knowledge Archive cards dynamically from real platform modules
 * and authorized student documents. Never invents fake modules or exposes unauthorized files.
 */
export function buildArchiveItems({ documents = [], features = {}, referenceGeometryCount = 0 } = {}) {
  const authorizedModules = CORE_ARCHIVE_MODULES.filter((mod) => {
    if (mod.featureFlag === 'concept_labs' && features.concept_labs === false) return false;
    if (mod.featureFlag === 'public_research' && features.public_research === false) return false;
    return true;
  }).map((m) => ({
    ...m,
    subtitle: m.category,
  }));

  const authorizedDocs = Array.isArray(documents)
    ? documents.slice(0, 5).map((doc, idx) => ({
        id: `archive_doc_${doc.doc_id || idx}`,
        route: 'documents',
        docId: doc.doc_id,
        title: doc.filename || 'Indexed Handout',
        subtitle: `${(doc.source_type || 'txt').toUpperCase()} · ${doc.passage_count || 0} indexed passages`,
        note: `Authorized handout in your current workspace (${doc.page_count ? `${doc.page_count} pages, ` : ''}${doc.passage_count || 0} passages ready for citation-verified search, quizzes, and recovery plans).`,
        motif: idx % 2 === 0 ? 'notebook' : 'collection',
      }))
    : [];

  let combined = [...authorizedModules, ...authorizedDocs];

  // Optional 21-card geometry comparison harness when explicitly invoked (?archiveMode=reference21)
  if (referenceGeometryCount === 21) {
    while (combined.length < 21) {
      const i = combined.length;
      const base = authorizedModules[i % authorizedModules.length];
      combined.push({
        ...base,
        id: `${base.id}_geo_${i}`,
        title: `${base.title}`,
        motif: MOTIFS[i % MOTIFS.length],
      });
    }
    combined = combined.slice(0, 21);
  }

  return combined.map((item, idx) => {
    const isPortraitCard = idx === 19 || (combined.length < 20 && idx === combined.length - 1 && combined.length >= 16);
    const artUrl = createEditorialSvgDataUrl({
      title: item.title,
      tag: item.subtitle || 'Workshop AI',
      motif: item.motif,
      tall: isPortraitCard,
      index: idx,
      theme: 'light',
    });
    return {
      ...item,
      index: idx,
      tall: isPortraitCard,
      thumbUrl: artUrl,
      fullUrl: artUrl,
    };
  });
}

export const ARCHIVE_EMBLEM_SVG_URL = createEditorialSvgDataUrl({
  title: 'Workshop AI',
  tag: 'Knowledge Archive',
  motif: 'sculpture',
  tall: false,
  index: 99,
  theme: 'light',
});
