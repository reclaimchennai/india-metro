import React, { createContext, useContext, useDeferredValue, useMemo } from 'react';
import { useBuilder } from './store';
import type { BuilderDoc } from './doc';

/**
 * Panels read the document through this context, one step behind the
 * canvas (React's deferred rendering): a drag repaints the map every frame
 * and the panels catch up when there is time.
 */
const DocCtx = createContext<BuilderDoc | null>(null);
export const useDoc = () => useContext(DocCtx)!;

export const DeferredDoc: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const live = useBuilder((s) => s.doc)!;
  const doc = useDeferredValue(live);
  return useMemo(() => <DocCtx.Provider value={doc}>{children}</DocCtx.Provider>, [doc, children]);
};
