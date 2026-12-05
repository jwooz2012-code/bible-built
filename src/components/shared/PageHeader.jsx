import React from 'react';
import Holly from '@/components/holiday/Holly';
import { motion } from 'framer-motion';

export default function PageHeader({ title, subtitle }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-3"
    >
      <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">{title}<Holly size={26} /></h1>
      {subtitle && <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>}
    </motion.div>
  );
}