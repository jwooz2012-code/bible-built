import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Sparkles, X, ChevronRight } from 'lucide-react';

// Entry point to "Year in the Word". On Home it can be dismissed; on Stats it stays.
export default function RecapEntryCard({ year, returnTo, onDismiss }) {
  const navigate = useNavigate();
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      className="mb-5 overflow-hidden"
      data-recap-entry
    >
      <div
        className="px-4 py-3.5 flex items-center gap-3.5 text-white"
        style={{ background: 'linear-gradient(135deg, #14532D 0%, #1E3A8A 100%)', borderRadius: 16 }}
      >
        <button
          onClick={() => navigate(`/recap?year=${year}`, { state: { returnTo } })}
          className="flex items-center gap-3.5 flex-1 min-w-0 text-left"
        >
          <div className="w-9 h-9 flex items-center justify-center shrink-0" style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 999 }}>
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Your {year} in the Word is ready</p>
            <p className="text-xs text-white/75 mt-0.5">See your year of reading, then share it</p>
          </div>
          <ChevronRight className="w-4 h-4 text-white/70 shrink-0" />
        </button>
        {onDismiss && (
          <button onClick={onDismiss} className="p-1 -mr-1 text-white/70 hover:text-white" aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </motion.div>
  );
}
