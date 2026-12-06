import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { profileData } from '../../data/portfolioData';
import Reveal from '../Reveal';
import useMotionPreferences from '../../motion/useMotionPreferences';
import { DURATION, EASE } from '../../motion/tokens';
import world from '../../world/worldStore';

/**
 * DispatchPage.jsx — Chapter 04
 * Physical Dossier Page: Direct message dispatch form plus one-click copy
 * for email, GitHub, and LinkedIn.
 */
export default function DispatchPage() {
  const [copied, setCopied] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', subject: '', message: '' });
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { reducedMotion } = useMotionPreferences();

  useEffect(() => () => {
    world.set({ focusedField: null, isTyping: false });
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profileData.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      window.location.href = `mailto:${profileData.email}`;
    }
  };

  const updateField = (field, value) => {
    const next = { ...formData, [field]: value };
    setFormData(next);
    world.set({
      dispatch: next,
      isTyping: true,
      focusedField: field,
      dispatchStatus: 'idle',
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.message) return;
    setIsSubmitting(true);
    world.set({ dispatch: formData, dispatchStatus: 'submitting', isTyping: false, focusedField: null });

    // Simulate clean dispatch transmission
    setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
      world.set({ dispatchStatus: 'sent' });
    }, 700);
  };

  return (
    <div className="space-y-10 w-full">
      {/* Physical Sheet Header */}
      <div className="world-patrol-band flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-white/[0.08] font-mono text-xs font-medium text-slate-400">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f0ff]" />
          <span className="text-cyan-300 font-semibold tracking-wider uppercase">
            CHAPTER 04 // COMMUNICATION DISPATCH
          </span>
        </div>
        <div className="tracking-widest uppercase text-slate-500">
          CHANNEL // DIRECT ENCRYPTED ENDPOINT
        </div>
        <div className="world-patrol-lane" data-world-patrol="dispatch" aria-hidden="true" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Direct Message Form */}
        <Reveal className="lg:col-span-7">
        <div className="space-y-5">
          <div>
            <h2
              data-guide="dispatch-heading"
              data-guide-text="Transmit an engineering brief or inquiry."
              className="font-display text-2xl sm:text-3xl font-bold text-white"
            >
              Transmit an Engineering Brief
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-1">
              Send a project scope, contract opportunity, or engineering inquiry
            </p>
          </div>

          {submitted ? (
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: reducedMotion ? 0 : DURATION.slow, ease: EASE.outQuint }}
              className="p-6 rounded-xl bg-cyan-950/20 border border-cyan-400/40 text-center space-y-3"
            >
              <span className="w-9 h-9 rounded-full bg-cyan-400/15 border border-cyan-400/30 text-cyan-300 inline-flex items-center justify-center">
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
                  <motion.path
                    d="M5 12.5l4.2 4.2L19 7"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={reducedMotion ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: reducedMotion ? 0 : 0.45, delay: reducedMotion ? 0 : 0.12, ease: EASE.outQuint }}
                  />
                </svg>
              </span>
              <h3 className="font-display text-lg font-bold text-white">
                Dispatch Transmitted Successfully
              </h3>
              <p className="text-xs font-mono text-slate-300 max-w-sm mx-auto">
                Thank you, {formData.name}. Your message has been logged. Godwin typically responds within 24 hours.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setFormData({ name: '', email: '', subject: '', message: '' });
                  world.set({
                    dispatch: { name: '', email: '', subject: '', message: '' },
                    dispatchStatus: 'idle',
                    isTyping: false,
                    focusedField: null,
                  });
                }}
                className="mt-2 px-4 py-1.5 rounded text-xs font-mono text-cyan-300 hover:underline"
              >
                Send another dispatch →
              </button>
            </motion.div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="name" className="block font-mono text-xs text-slate-400">
                    Your Name *
                  </label>
                  <input
                    id="name"
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    onFocus={() => world.set({ focusedField: 'name', isTyping: true })}
                    onBlur={() => world.set({ focusedField: null, isTyping: false })}
                    placeholder="e.g. Elena Vance"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#101419] border border-white/10 focus:border-cyan-400 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="email" className="block font-mono text-xs text-slate-400">
                    Email Address *
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    onFocus={() => world.set({ focusedField: 'email', isTyping: true })}
                    onBlur={() => world.set({ focusedField: null, isTyping: false })}
                    placeholder="name@company.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#101419] border border-white/10 focus:border-cyan-400 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="subject" className="block font-mono text-xs text-slate-400">
                  Subject / Scope
                </label>
                <input
                  id="subject"
                  type="text"
                  value={formData.subject}
                  onChange={(e) => updateField('subject', e.target.value)}
                  onFocus={() => world.set({ focusedField: 'subject', isTyping: true })}
                  onBlur={() => world.set({ focusedField: null })}
                  placeholder="e.g. Full-Stack Role / AI Automation Build"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#101419] border border-white/10 focus:border-cyan-400 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="message" className="block font-mono text-xs text-slate-400">
                  Message *
                </label>
                <textarea
                  id="message"
                  required
                  rows={4}
                  value={formData.message}
                  onChange={(e) => updateField('message', e.target.value)}
                  onFocus={() => world.set({ focusedField: 'message', isTyping: true })}
                  onBlur={() => world.set({ focusedField: null })}
                  placeholder="Describe your architecture requirements, timeline, or team role..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#101419] border border-white/10 focus:border-cyan-400 text-sm text-slate-100 placeholder:text-slate-600 outline-none transition-colors resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto px-6 py-2.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs sm:text-sm font-semibold tracking-wider uppercase transition-all duration-150 flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,240,255,0.25)] disabled:opacity-50"
              >
                {isSubmitting && (
                  <motion.span
                    aria-hidden="true"
                    className="w-3 h-3 rounded-full border-2 border-slate-900/30 border-t-slate-900"
                    animate={reducedMotion ? undefined : { rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 0.7, ease: 'linear' }}
                  />
                )}
                <span>{isSubmitting ? 'Transmitting...' : 'Dispatch Message'}</span>
                <span aria-hidden="true">→</span>
              </button>
            </form>
          )}
        </div>
        </Reveal>

        {/* Right Column: Direct Endpoints */}
        <Reveal className="lg:col-span-5" delay={0.06}>
        <div className="space-y-5">
          <div className="world-anchor world-anchor--uplink" data-world-anchor="dispatch" aria-hidden="true">
            <span className="world-anchor__label">UPLINK 04 // HOLO-DESK</span>
            <span className="world-anchor__meta">LIVE TYPEFEED</span>
          </div>

          <div>
            <h3 className="font-display text-xl font-bold text-white">
              Direct Communication Endpoints
            </h3>
            <p className="text-xs font-mono text-slate-400 mt-1">
              Immediate contact channels and verified professional profiles
            </p>
          </div>

          {/* Copyable Email Box */}
          <div className="p-5 rounded-xl bg-[#14181f] border border-white/[0.08] space-y-3">
            <span className="block font-mono text-[10px] uppercase tracking-widest text-slate-400">
              Primary Electronic Mail
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="px-3.5 py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 font-mono text-xs sm:text-sm flex items-center gap-2 transition-all"
              >
                <span>{profileData.email}</span>
                <span className="text-xs">{copied ? '✓ Copied' : '📋 Copy'}</span>
              </button>
              <a
                href={`mailto:${profileData.email}`}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-mono text-xs border border-white/10 transition-colors"
              >
                Mailto ↗
              </a>
            </div>
          </div>

          {/* External Social Profiles */}
          <div className="space-y-2.5">
            <a
              href={profileData.github}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 rounded-xl bg-[#14181f] border border-white/[0.08] hover:border-cyan-400/40 flex items-center justify-between text-xs font-mono text-slate-200 transition-colors group"
            >
              <div className="flex items-center gap-3">
                <span className="w-2 h-2 rounded-full bg-slate-500 group-hover:bg-cyan-400 transition-colors" />
                <span className="font-semibold">GitHub Profile &amp; Repositories</span>
              </div>
              <span className="text-slate-500 group-hover:text-cyan-400 transition-colors">↗</span>
            </a>

            <a
              href={profileData.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="p-4 rounded-xl bg-[#14181f] border border-white/[0.08] hover:border-cyan-400/40 flex items-center justify-between text-xs font-mono text-slate-200 transition-colors group"
            >
              <div className="flex items-center gap-3">
                <span className="w-2 h-2 rounded-full bg-slate-500 group-hover:bg-cyan-400 transition-colors" />
                <span className="font-semibold">LinkedIn Professional Network</span>
              </div>
              <span className="text-slate-500 group-hover:text-cyan-400 transition-colors">↗</span>
            </a>
          </div>

          {/* Location & Timezone Summary */}
          <div className="p-4 rounded-xl bg-[#101419] border border-white/[0.06] text-xs font-mono text-slate-400 space-y-1">
            <div className="text-slate-300 font-semibold uppercase">
              Location &amp; Working Hours
            </div>
            <div>Based in Nairobi, Kenya (UTC+3 / East Africa Time).</div>
            <div>Equipped for high-bandwidth remote collaboration across EU, US, and African timezones.</div>
          </div>
        </div>
        </Reveal>
      </div>
    </div>
  );
}
