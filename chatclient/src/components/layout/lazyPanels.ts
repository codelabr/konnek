import { lazy } from 'react';

// Side panels opened on demand (room info, message search, summaries) are lazy chunks, prefetched when idle
export const loadRightPanel = () => import('./RightPanel');
export const loadSearchPanel = () => import('../chat/SearchPanel');
export const loadSummaryPanel = () => import('../summary/SummaryPanel');

export const LazyRightPanel = lazy(() => loadRightPanel().then((m) => ({ default: m.RightPanel })));
export const LazySearchPanel = lazy(() => loadSearchPanel().then((m) => ({ default: m.SearchPanel })));
export const LazySummaryPanel = lazy(() => loadSummaryPanel().then((m) => ({ default: m.SummaryPanel })));
