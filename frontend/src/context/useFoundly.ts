import { createContext, useContext } from 'react';
import type { FoundlyContextValue } from './FoundlyContext';

export const FoundlyContext = createContext<FoundlyContextValue | undefined>(undefined);

export const useFoundly = () => {
  const ctx = useContext(FoundlyContext);
  if (!ctx) {
    throw new Error('useFoundly must be used within a FoundlyProvider');
  }
  return ctx;
};
