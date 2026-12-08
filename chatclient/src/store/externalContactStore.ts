import { create } from 'zustand';
import type { ExternalContact, ExternalContactRequest } from '../types/sip';
import { externalContactApi } from '../api/externalContactApi';

interface ExternalContactState {
  contacts: ExternalContact[];
  isLoading: boolean;
  error: string | null;

  // Actions
  setContacts: (contacts: ExternalContact[]) => void;
  loadContacts: () => Promise<void>;
  searchContacts: (query: string) => Promise<ExternalContact[]>;
  findByPhoneNumber: (phoneNumber: string) => Promise<ExternalContact | null>;
  createContact: (request: ExternalContactRequest) => Promise<ExternalContact>;
  updateContact: (id: number, request: ExternalContactRequest) => Promise<ExternalContact>;
  deleteContact: (id: number) => Promise<void>;
  clearError: () => void;
}

export const useExternalContactStore = create<ExternalContactState>((set, get) => ({
  contacts: [],
  isLoading: false,
  error: null,

  setContacts: (contacts) => set({ contacts }),

  loadContacts: async () => {
    set({ isLoading: true, error: null });
    try {
      const contacts = await externalContactApi.getContacts();
      set({ contacts, isLoading: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load contacts';
      set({ error: message, isLoading: false });
    }
  },

  searchContacts: async (query: string) => {
    try {
      return await externalContactApi.searchContacts(query);
    } catch {
      return [];
    }
  },

  findByPhoneNumber: async (phoneNumber: string) => {
    // First check local cache
    const { contacts } = get();
    const cached = contacts.find((c) => c.phoneNumber === phoneNumber);
    if (cached) return cached;

    // Then check server
    return await externalContactApi.findByPhoneNumber(phoneNumber);
  },

  createContact: async (request: ExternalContactRequest) => {
    set({ error: null });
    try {
      const contact = await externalContactApi.createContact(request);
      set((state) => ({
        contacts: [...state.contacts, contact].sort((a, b) => a.name.localeCompare(b.name)),
      }));
      return contact;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create contact';
      set({ error: message });
      throw error;
    }
  },

  updateContact: async (id: number, request: ExternalContactRequest) => {
    set({ error: null });
    try {
      const contact = await externalContactApi.updateContact(id, request);
      set((state) => ({
        contacts: state.contacts
          .map((c) => (c.id === id ? contact : c))
          .sort((a, b) => a.name.localeCompare(b.name)),
      }));
      return contact;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update contact';
      set({ error: message });
      throw error;
    }
  },

  deleteContact: async (id: number) => {
    set({ error: null });
    try {
      await externalContactApi.deleteContact(id);
      set((state) => ({
        contacts: state.contacts.filter((c) => c.id !== id),
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete contact';
      set({ error: message });
      throw error;
    }
  },

  clearError: () => set({ error: null }),
}));
