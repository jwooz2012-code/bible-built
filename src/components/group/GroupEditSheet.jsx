import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Camera, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { useTheme } from '@/components/ThemeProvider';

const JOIN_MODES = [
  { value: 'private', label: 'Private', hint: 'Only people with your invite link or join code' },
  { value: 'request', label: 'Ask to join', hint: 'Shows in group search; you approve each person' },
  { value: 'open', label: 'Open', hint: 'Shows in group search; anyone can join' },
];

export default function GroupEditSheet({ group, onClose, onSaved }) {
  const { energyMode } = useTheme();
  const [name, setName] = useState(group.name ?? '');
  const [joinMode, setJoinMode] = useState(JOIN_MODES.some((m) => m.value === group.joinMode) ? group.joinMode : 'private');
  const [avatarUrl, setAvatarUrl] = useState(group.avatarUrl ?? '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setAvatarUrl(file_url);
    } catch {
      toast.error('Failed to upload image');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      // Who can join is only sent when it changed, so saving a name or photo never depends on it.
      const currentMode = JOIN_MODES.some((m) => m.value === group.joinMode) ? group.joinMode : 'private';
      await base44.entities.Group.update(group.id, {
        name: name.trim(),
        avatarUrl: avatarUrl || null,
        ...(joinMode !== currentMode ? { joinMode } : {}),
      });
      toast.success('Group updated!');
      onSaved({ ...group, name: name.trim(), avatarUrl: avatarUrl || null, joinMode });
      onClose();
    } catch {
      toast.error('Could not save changes');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-end"
        style={{ paddingBottom: 80 }}
        onClick={onClose}
      >
        <div className={`absolute inset-0 backdrop-blur-sm ${energyMode ? 'bg-black/70' : 'bg-black/50'}`} />
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="relative w-full rounded-t-3xl max-w-lg mx-auto overflow-y-auto"
          style={energyMode
            ? { background: 'hsl(var(--card))', borderTop: '1px solid hsl(var(--primary) / 0.4)', boxShadow: '0 -4px 30px hsl(var(--primary) / 0.15)', maxHeight: 'calc(100vh - 160px)' }
            : { background: 'hsl(var(--card))', maxHeight: 'calc(100vh - 160px)' }
          }
          onClick={e => e.stopPropagation()}
        >
          {/* Handle */}
          <div className="flex justify-center pt-3 pb-1">
            <div className="w-10 h-1 rounded-full bg-border" />
          </div>

          <div className="flex items-center justify-between px-6 pt-2 pb-4">
            <h3 className="text-[17px] font-semibold text-foreground">Edit Group</h3>
            <button onClick={onClose} className="p-1 rounded-full hover:bg-accent">
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          <div className="px-6 space-y-5 pb-10">
            {/* Avatar */}
            <div className="flex flex-col items-center gap-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="relative w-20 h-20 rounded-2xl overflow-hidden bg-muted border-2 border-dashed border-border hover:border-foreground/30 transition-colors flex items-center justify-center"
              >
                {uploadingPhoto ? (
                  <Loader2 className="w-6 h-6 text-muted-foreground animate-spin" />
                ) : avatarUrl ? (
                  <img src={avatarUrl} alt="group avatar" className="w-full h-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center gap-1">
                    <Camera className="w-6 h-6 text-muted-foreground" />
                    <span className="text-[10px] text-muted-foreground font-medium">Add Photo</span>
                  </div>
                )}
                {avatarUrl && !uploadingPhoto && (
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                    <Camera className="w-5 h-5 text-white" />
                  </div>
                )}
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
              {avatarUrl && (
                <button
                  onClick={() => setAvatarUrl('')}
                  className="text-xs text-muted-foreground hover:text-destructive transition-colors"
                >
                  Remove photo
                </button>
              )}
            </div>

            {/* Name */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
                Group Name
              </label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={40}
                className="w-full h-11 px-4 rounded-xl border border-border bg-muted text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="Enter group name…"
              />
            </div>

            {/* Who can join */}
            <div role="radiogroup" aria-label="Who can join">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 block">
                Who Can Join
              </label>
              <div className="space-y-2">
                {JOIN_MODES.map((m) => {
                  const picked = joinMode === m.value;
                  return (
                    <button
                      key={m.value}
                      role="radio"
                      aria-checked={picked}
                      onClick={() => setJoinMode(m.value)}
                      className="w-full text-left px-4 py-3 rounded-xl border-2 flex items-center gap-3 transition-colors"
                      style={{ borderColor: picked ? '#22C55E' : 'hsl(var(--border))', background: picked ? 'rgba(34,197,94,0.08)' : 'hsl(var(--muted))' }}
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-foreground">{m.label}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{m.hint}</p>
                      </div>
                      <div
                        className="w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center"
                        style={{ borderColor: picked ? '#22C55E' : 'hsl(var(--border))' }}
                      >
                        {picked && <div className="w-2.5 h-2.5 rounded-full" style={{ background: '#22C55E' }} />}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground mt-2">Prayer requests and reading stay visible to members only.</p>
            </div>

            {/* Save */}
            <button
              onClick={handleSave}
              disabled={saving || !name.trim()}
              className="w-full h-14 rounded-2xl text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-opacity"
              style={energyMode
                ? { background: 'hsl(var(--primary))', color: '#fff', boxShadow: '0 0 16px hsl(var(--primary) / 0.5)' }
                : { background: 'hsl(var(--foreground))', color: 'hsl(var(--background))' }
              }
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Changes'}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}