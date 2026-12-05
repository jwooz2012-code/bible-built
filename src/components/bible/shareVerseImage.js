// Draws selected verses onto a 1080×1350 image (a good size for stories and posts)
// and shares it, or downloads it where sharing files isn't supported.

const WIDTH = 1080;
const HEIGHT = 1350;
const PADDING_X = 110;
const TEXT_TOP = 250;
const TEXT_BOTTOM = HEIGHT - 330;
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Largest font size (64 down to 30) at which the verse fits; past that, trim with an ellipsis.
function layoutVerse(ctx, text) {
  const maxWidth = WIDTH - PADDING_X * 2;
  const maxHeight = TEXT_BOTTOM - TEXT_TOP;
  for (let size = 64; size >= 30; size -= 2) {
    ctx.font = `${size}px ${SERIF}`;
    const lineHeight = Math.round(size * 1.45);
    const lines = wrapLines(ctx, text, maxWidth);
    if (lines.length * lineHeight <= maxHeight) return { size, lineHeight, lines };
  }
  const size = 30;
  ctx.font = `${size}px ${SERIF}`;
  const lineHeight = Math.round(size * 1.45);
  const maxLines = Math.floor(maxHeight / lineHeight);
  const lines = wrapLines(ctx, text, maxWidth).slice(0, maxLines);
  lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[\s,;:.]+$/, '')}…`;
  return { size, lineHeight, lines };
}

export function drawVerseImage({ text, reference }) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, '#14532D');
  bg.addColorStop(1, '#0B1437');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Soft glow behind the verse.
  const glow = ctx.createRadialGradient(WIDTH / 2, HEIGHT * 0.42, 50, WIDTH / 2, HEIGHT * 0.42, WIDTH * 0.75);
  glow.addColorStop(0, 'rgba(255,255,255,0.10)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Large opening quote mark.
  ctx.fillStyle = 'rgba(253, 230, 138, 0.9)';
  ctx.font = `bold 180px ${SERIF}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('“', PADDING_X - 12, TEXT_TOP - 20);

  const { size, lineHeight, lines } = layoutVerse(ctx, text);
  ctx.font = `${size}px ${SERIF}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'top';
  const blockHeight = lines.length * lineHeight;
  const startY = TEXT_TOP + Math.max(0, (TEXT_BOTTOM - TEXT_TOP - blockHeight) / 2);
  lines.forEach((line, i) => ctx.fillText(line, PADDING_X, startY + i * lineHeight));

  // Gold rule and reference.
  const refY = Math.min(startY + blockHeight + 70, HEIGHT - 250);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(PADDING_X, refY, 90, 5);
  ctx.fillStyle = '#FDE68A';
  ctx.font = `600 44px ${SANS}`;
  ctx.fillText(reference, PADDING_X, refY + 34);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `500 30px ${SANS}`;
  ctx.fillText('King James Version', PADDING_X, refY + 92);

  // Footer.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `700 28px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText('BIBLE BUILT', WIDTH / 2, HEIGHT - 90);

  return canvas;
}

function fileNameFor(reference) {
  return `${reference.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'verse'}.png`;
}

/** Returns 'shared', 'downloaded' or 'cancelled'. Throws if the image couldn't be made. */
export async function shareVerseImage({ text, reference }) {
  const canvas = drawVerseImage({ text, reference });
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create image');
  const name = fileNameFor(reference);
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: reference });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      throw err;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
