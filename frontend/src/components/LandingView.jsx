import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileCheck2,
  GitBranch,
  GraduationCap,
  Layers,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';

const SAMPLE_DEMOS = {
  v1: {
    label: 'Sample: Workshop Handout — Version 1',
    filename: 'workshop_handout_v1.txt',
    question: 'Which file do I hand in after the second exercise?',
    answer: 'Submit results.csv after Lab 2.',
    citation: '[1] workshop_handout_v1.txt · Section 2 · Paragraph 3',
    quote:
      'In the second exercise (Lab 2), compute the mean and median completion time per workshop track and filter out incomplete entries with fewer than three responses. Submit results.csv after Lab 2.',
  },
  v2: {
    label: 'Sample: Workshop Handout — Version 2 (Replaced)',
    filename: 'workshop_handout_v2.txt',
    question: 'Which file do I hand in after the second exercise?',
    answer: 'You should hand in summary.pdf after the second exercise.',
    citation: '[1] workshop_handout_v2.txt · Section 2 · Paragraph 3',
    quote:
      'In the second exercise (Lab 2), compute the mean and median completion time per workshop track and filter out incomplete entries with fewer than three responses. Submit summary.pdf after Lab 2.',
  },
};

export default function LandingView({ onStartLearning, onTriggerUpload }) {
  const [sampleVersion, setSampleVersion] = useState('v1');
  const demo = SAMPLE_DEMOS[sampleVersion];

  return (
    <div className="view-scroll">
      <div className="landing-container">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <span className="landing-badge">Workshop AI 3.2 · Verified Hybrid RAG Platform</span>
            <h1>Miss a workshop, not the knowledge.</h1>
            <p className="landing-lead">
              Upload text-based PDF or TXT handouts, ask questions in your own words, verify every
              claim against clickable verbatim source passages, and catch up fast with recovery
              plans, quizzes, flashcards, and concept maps.
            </p>
            <div className="landing-cta-row">
              <button type="button" className="btn btn-primary btn-lg" onClick={onStartLearning}>
                <span>Start Learning</span>
                <ArrowRight size={17} />
              </button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={onTriggerUpload}>
                <Upload size={17} />
                <span>Upload Handout</span>
              </button>
            </div>
          </div>

          <div className="landing-preview-card">
            <div className="preview-header">
              <span>Interactive Sample Preview (Labeled Demo Data)</span>
              <div className="preview-toggle">
                <button
                  type="button"
                  className={`chip-toggle ${sampleVersion === 'v1' ? 'active' : ''}`}
                  onClick={() => setSampleVersion('v1')}
                >
                  Version 1
                </button>
                <button
                  type="button"
                  className={`chip-toggle ${sampleVersion === 'v2' ? 'active' : ''}`}
                  onClick={() => setSampleVersion('v2')}
                >
                  Version 2
                </button>
              </div>
            </div>

            <div className="preview-meta">{demo.label}</div>
            <div className="preview-q">Q: {demo.question}</div>
            <div className="preview-a">
              <strong>A:</strong> {demo.answer} <span className="preview-cit-pill">[1]</span>
            </div>
            <div className="preview-source-box">
              <div className="preview-source-loc">
                <FileCheck2 size={14} />
                <span>{demo.citation}</span>
              </div>
              <blockquote>{demo.quote}</blockquote>
            </div>
          </div>
        </section>

        <section className="landing-section">
          <h2>How Hybrid RAG &amp; Citation Verification Works</h2>
          <div className="pipeline-grid">
            <div className="pipeline-step">
              <span className="step-icon-well kpi-indigo"><Layers size={20} /></span>
              <h3>1. Structure-Aware Chunking</h3>
              <p>Splits PDFs by page and TXT notes by section &amp; paragraph while preserving verbatim text.</p>
            </div>
            <div className="pipeline-step">
              <span className="step-icon-well kpi-teal"><Search size={20} /></span>
              <h3>2. Hybrid FAISS + BM25 RRF</h3>
              <p>Fuses dense <code>all-MiniLM-L6-v2</code> vectors with BM25 keyword search and exact-identifier reranking.</p>
            </div>
            <div className="pipeline-step">
              <span className="step-icon-well kpi-violet"><Cpu size={20} /></span>
              <h3>3. Grounded Groq Generation</h3>
              <p>Frames passages inside untrusted-data boundaries to resist prompt injection and abstains when absent.</p>
            </div>
            <div className="pipeline-step">
              <span className="step-icon-well kpi-emerald"><ShieldCheck size={20} /></span>
              <h3>4. Strict Backend Verification</h3>
              <p>Rejects unretrieved passage IDs and reads every quotation straight from your stored document.</p>
            </div>
          </div>
        </section>

        <section className="landing-section">
          <h2>Built for Missed Workshop Recovery</h2>
          <div className="feature-showcase-grid">
            <div className="feature-card">
              <span className="step-icon-well kpi-indigo"><GraduationCap size={20} /></span>
              <h3>5 to 60 Minute Recovery Plans</h3>
              <p>Generate tailored catch-up plans with prerequisites, examples, exercises, and checkpoints.</p>
            </div>
            <div className="feature-card">
              <span className="step-icon-well kpi-emerald"><CheckCircle2 size={20} /></span>
              <h3>Smart Quizzes &amp; Spaced Repetition</h3>
              <p>Deterministic objective grading, labeled AI short-answer feedback, and SM-2 flashcards.</p>
            </div>
            <div className="feature-card">
              <span className="step-icon-well kpi-violet"><GitBranch size={20} /></span>
              <h3>Concept Mind Maps &amp; Eval Lab</h3>
              <p>Interactive React Flow concept graphs and real Recall@K / MRR retrieval benchmarks.</p>
            </div>
          </div>
        </section>

        <footer className="landing-footer">
          <span>Workshop AI — Intelligent Learning &amp; Knowledge Recovery System</span>
          <span>React · FastAPI · FAISS · Hugging Face all-MiniLM-L6-v2 · Groq</span>
        </footer>
      </div>
    </div>
  );
}
