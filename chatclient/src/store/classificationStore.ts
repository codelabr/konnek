import { create } from 'zustand';
import type { Classification } from '../types/classification';
import { classificationApi } from '../api/classificationApi';

export type ReadFilter = 'all' | 'unread';
export type SidebarView = 'chats' | 'calls';

interface ClassificationState {
  classifications: Classification[];
  isLoading: boolean;
  error: string | null;
  selectedFilter: number | null; // null = all, classification ID for filtering
  readFilter: ReadFilter; // 'all' or 'unread'
  sidebarView: SidebarView; // 'chats' or 'calls'

  // Actions
  fetchClassifications: () => Promise<void>;
  createClassification: (name: string, color?: string) => Promise<Classification>;
  updateClassification: (id: number, name?: string, color?: string) => Promise<Classification>;
  deleteClassification: (id: number) => Promise<void>;
  reorderClassifications: (orderedIds: number[]) => Promise<void>;
  setSelectedFilter: (classificationId: number | null) => void;
  setReadFilter: (filter: ReadFilter) => void;
  setSidebarView: (view: SidebarView) => void;

  // Local state updates (for WebSocket sync)
  setClassifications: (classifications: Classification[]) => void;
  addClassification: (classification: Classification) => void;
  removeClassification: (id: number) => void;
  updateClassificationLocal: (classification: Classification) => void;
}

export const useClassificationStore = create<ClassificationState>((set) => ({
  classifications: [],
  isLoading: false,
  error: null,
  selectedFilter: null,
  readFilter: 'all',
  sidebarView: 'chats',

  fetchClassifications: async () => {
    set({ isLoading: true, error: null });
    try {
      const classifications = await classificationApi.getClassifications();
      set({ classifications, isLoading: false });
    } catch (error) {
      set({ error: 'Failed to fetch classifications', isLoading: false });
      throw error;
    }
  },

  createClassification: async (name: string, color?: string) => {
    try {
      const classification = await classificationApi.createClassification({ name, color });
      set((state) => {
        // Avoid duplicates - WebSocket might have already added it
        if (state.classifications.some((c) => c.id === classification.id)) {
          return state;
        }
        return {
          classifications: [...state.classifications, classification],
        };
      });
      return classification;
    } catch (error) {
      set({ error: 'Failed to create classification' });
      throw error;
    }
  },

  updateClassification: async (id: number, name?: string, color?: string) => {
    try {
      const classification = await classificationApi.updateClassification(id, { name, color });
      set((state) => ({
        classifications: state.classifications.map((c) =>
          c.id === id ? classification : c
        ),
      }));
      return classification;
    } catch (error) {
      set({ error: 'Failed to update classification' });
      throw error;
    }
  },

  deleteClassification: async (id: number) => {
    try {
      await classificationApi.deleteClassification(id);
      set((state) => ({
        classifications: state.classifications.filter((c) => c.id !== id),
        // Clear filter if we deleted the selected classification
        selectedFilter: state.selectedFilter === id ? null : state.selectedFilter,
      }));
    } catch (error) {
      set({ error: 'Failed to delete classification' });
      throw error;
    }
  },

  reorderClassifications: async (orderedIds: number[]) => {
    try {
      const classifications = await classificationApi.reorderClassifications(orderedIds);
      set({ classifications });
    } catch (error) {
      set({ error: 'Failed to reorder classifications' });
      throw error;
    }
  },

  setSelectedFilter: (classificationId: number | null) => {
    set({ selectedFilter: classificationId });
  },

  setReadFilter: (filter: ReadFilter) => {
    set({ readFilter: filter });
  },

  setSidebarView: (view: SidebarView) => {
    set({ sidebarView: view });
  },

  // Local state updates for WebSocket sync
  setClassifications: (classifications) => set({ classifications }),

  addClassification: (classification) =>
    set((state) => {
      // Avoid duplicates - only add if not already present
      if (state.classifications.some((c) => c.id === classification.id)) {
        return state;
      }
      return {
        classifications: [...state.classifications, classification],
      };
    }),

  removeClassification: (id) =>
    set((state) => ({
      classifications: state.classifications.filter((c) => c.id !== id),
      selectedFilter: state.selectedFilter === id ? null : state.selectedFilter,
    })),

  updateClassificationLocal: (classification) =>
    set((state) => ({
      classifications: state.classifications.map((c) =>
        c.id === classification.id ? classification : c
      ),
    })),
}));
