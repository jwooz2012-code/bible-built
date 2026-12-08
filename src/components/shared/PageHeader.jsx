import React from 'react';
import Holly from '@/components/holiday/Holly';
import { motion } from 'framer-motion';

// The title at the top of a main page. `action` (e.g. a bell) sits on the right;
// `titleSize` lets a long title stay on one line beside it.
export default function PageHeader({ title, subtitle, action, titleSize = 'text-3xl' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-3 flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <h1 className={`${titleSize} font-semibold text-foreground flex items-center gap-2`}>{title}<Holly size={26} /></h1>
        {subtitle && <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </motion.div>
  );
}