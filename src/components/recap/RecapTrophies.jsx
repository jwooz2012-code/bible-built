import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

// Keepsakes on Profile for each "Year in the Word" someone finished on this phone.
// Each one reopens that year's recap.

export function readRecapTrophies() {
  const trophies = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('bb_recap_trophy_')) continue;
      const t = JSON.parse(localStorage.getItem(key) || 'null');
      if (t && Number.isInteger(t.year)) trophies.push(t);
    }
  } catch { /* storage unavailable: no trophies */ }
  return trophies.sort((a, b) => b.year - a.year);
}

export default function RecapTrophies({ trophies }) {
  const navigate = useNavigate();
  const list = useMemo(() => trophies ?? readRecapTrophies(), [trophies]);
  if (!list.length) return null;
  return (
    <div className="space-y-2">
      {list.map((t) => (
        <button
          key={t.year}
          type="button"
          onClick={() => navigate(`/recap?year=${t.year}`, { state: { returnTo: '/profile' } })}
          className="w-full px-4 py-3 bg-card border border-border/60 rounded-xl hover:bg-accent/30 transition-colors flex items-center gap-3 text-left"
        >
          <span
            className="w-10 h-10 shrink-0 flex items-center justify-center text-xl rounded-full"
            style={{ background: 'linear-gradient(135deg, #FDE68A, #F59E0B)', boxShadow: '0 2px 8px rgba(245,158,11,0.35)' }}
            aria-hidden="true"
          >
            🏆
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-foreground">{t.year} in the Word</span>
            <span className="block text-xs text-muted-foreground mt-0.5 truncate">
              {t.name ? `You read like ${t.name} ${t.emoji}` : 'Completed ✓'} · Tap to relive it
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>
      ))}
    </div>
  );
}
