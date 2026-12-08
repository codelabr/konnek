import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Search,
  Plus,
  Phone,
  MoreVertical,
  Edit2,
  Trash2,
  Loader2,
  User,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import { Avatar } from '../common/Avatar';
import { DraggableDialog } from '../common/DraggableDialog';
import { useExternalContactStore } from '../../store/externalContactStore';
import { useSipStore } from '../../store/sipStore';
import { sipService } from '../../services/sipService';
import { formatPhoneNumber, isValidVietnamPhoneNumber } from '../../utils/phoneValidation';
import type { ExternalContact, ExternalContactRequest } from '../../types/sip';

export function PhoneContactsList() {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<ExternalContact | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  // Store state
  const contacts = useExternalContactStore((state) => state.contacts);
  const isLoading = useExternalContactStore((state) => state.isLoading);
  const loadContacts = useExternalContactStore((state) => state.loadContacts);
  const createContact = useExternalContactStore((state) => state.createContact);
  const updateContact = useExternalContactStore((state) => state.updateContact);
  const deleteContact = useExternalContactStore((state) => state.deleteContact);

  const sipConnectionStatus = useSipStore((state) => state.connectionStatus);

  // Load contacts on mount
  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  // Filter contacts based on search
  const filteredContacts = searchQuery.trim()
    ? contacts.filter(
        (c) =>
          c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.phoneNumber.includes(searchQuery)
      )
    : contacts;

  // Close menu when clicking outside
  useEffect(() => {
    const handleClick = () => setOpenMenuId(null);
    if (openMenuId !== null) {
      document.addEventListener('click', handleClick);
    }
    return () => document.removeEventListener('click', handleClick);
  }, [openMenuId]);

  // Handle call
  const handleCall = useCallback(async (contact: ExternalContact) => {
    if (sipConnectionStatus !== 'connected') return;
    await sipService.makeCall(contact.phoneNumber, contact.name);
  }, [sipConnectionStatus]);

  // Handle delete
  const handleDelete = useCallback(async (id: number) => {
    if (window.confirm(t('contacts.deleteConfirm', 'Are you sure you want to delete this contact?'))) {
      await deleteContact(id);
    }
    setOpenMenuId(null);
  }, [deleteContact, t]);

  // Handle edit
  const handleEdit = useCallback((contact: ExternalContact) => {
    setEditingContact(contact);
    setIsAddDialogOpen(true);
    setOpenMenuId(null);
  }, []);

  // Handle save (create or update)
  const handleSave = useCallback(async (data: ExternalContactRequest) => {
    if (editingContact) {
      await updateContact(editingContact.id, data);
    } else {
      await createContact(data);
    }
    setIsAddDialogOpen(false);
    setEditingContact(null);
  }, [editingContact, createContact, updateContact]);

  // Handle close dialog
  const handleCloseDialog = useCallback(() => {
    setIsAddDialogOpen(false);
    setEditingContact(null);
  }, []);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Search and Add bar */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-200">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('contacts.searchPhoneContacts', 'Search phone contacts...')}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent text-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          onClick={() => setIsAddDialogOpen(true)}
          className="flex items-center gap-1.5 px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          {t('contacts.addContact', 'Add')}
        </button>
      </div>

      {/* Contacts list */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <User className="w-12 h-12 text-gray-300 mb-3" />
            <p className="text-gray-500">
              {searchQuery
                ? t('contacts.noMatchingContacts', 'No matching contacts')
                : t('contacts.noPhoneContacts', 'No phone contacts yet')}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setIsAddDialogOpen(true)}
                className="mt-4 flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg text-sm font-medium transition-colors"
              >
                <Plus className="w-4 h-4" />
                {t('contacts.addFirstContact', 'Add your first contact')}
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filteredContacts.map((contact) => (
              <ContactItem
                key={contact.id}
                contact={contact}
                isConnected={sipConnectionStatus === 'connected'}
                isMenuOpen={openMenuId === contact.id}
                onMenuToggle={(e) => {
                  e.stopPropagation();
                  setOpenMenuId(openMenuId === contact.id ? null : contact.id);
                }}
                onCall={() => handleCall(contact)}
                onEdit={() => handleEdit(contact)}
                onDelete={() => handleDelete(contact.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Contact Dialog */}
      <ContactFormDialog
        contact={editingContact}
        isOpen={isAddDialogOpen}
        onSave={handleSave}
        onClose={handleCloseDialog}
      />
    </div>
  );
}

// Contact Item Component
interface ContactItemProps {
  contact: ExternalContact;
  isConnected: boolean;
  isMenuOpen: boolean;
  onMenuToggle: (e: React.MouseEvent) => void;
  onCall: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function ContactItem({
  contact,
  isConnected,
  isMenuOpen,
  onMenuToggle,
  onCall,
  onEdit,
  onDelete,
}: ContactItemProps) {
  const { t } = useTranslation();

  return (
    <div className="flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors group">
      <div className="flex items-center gap-3 min-w-0">
        <Avatar
          src={contact.avatarUrl}
          alt={contact.name}
          size="md"
          className="flex-shrink-0"
        />
        <div className="min-w-0">
          <p className="font-medium text-gray-900 truncate">{contact.name}</p>
          <p className="text-sm text-gray-500 truncate">
            {formatPhoneNumber(contact.phoneNumber)}
          </p>
          {contact.email && (
            <p className="text-xs text-gray-400 truncate">{contact.email}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1">
        {/* Call button */}
        <button
          onClick={onCall}
          disabled={!isConnected}
          className={clsx(
            'p-2 rounded-full transition-colors',
            isConnected
              ? 'text-green-600 hover:bg-green-50 active:bg-green-100'
              : 'text-gray-300 cursor-not-allowed'
          )}
          title={isConnected ? t('contacts.callContact', 'Call') : t('sip.notConnected', 'Phone service not connected')}
        >
          <Phone className="w-5 h-5" />
        </button>

        {/* More menu */}
        <div className="relative">
          <button
            onClick={onMenuToggle}
            className="p-2 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors opacity-0 group-hover:opacity-100"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {isMenuOpen && (
            <div className="absolute right-0 top-full mt-1 w-40 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50">
              <button
                onClick={onEdit}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Edit2 className="w-4 h-4" />
                {t('common.edit', 'Edit')}
              </button>
              <button
                onClick={onDelete}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4" />
                {t('common.delete', 'Delete')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Contact Form Dialog Component
interface ContactFormDialogProps {
  contact: ExternalContact | null;
  isOpen: boolean;
  onSave: (data: ExternalContactRequest) => Promise<void>;
  onClose: () => void;
}

function ContactFormDialog({ contact, isOpen, onSave, onClose }: ContactFormDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(contact?.name || '');
  const [phoneNumber, setPhoneNumber] = useState(contact?.phoneNumber || '');
  const [email, setEmail] = useState(contact?.email || '');
  const [notes, setNotes] = useState(contact?.notes || '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset form when contact changes (switching between add/edit)
  useEffect(() => {
    setName(contact?.name || '');
    setPhoneNumber(contact?.phoneNumber || '');
    setEmail(contact?.email || '');
    setNotes(contact?.notes || '');
    setError(null);
  }, [contact]);

  const isEditing = !!contact;
  const isValid = name.trim() && phoneNumber.trim() && isValidVietnamPhoneNumber(phoneNumber);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;

    setIsSaving(true);
    setError(null);

    try {
      await onSave({
        name: name.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t('contacts.saveContactFailed', 'Failed to save contact'));
    } finally {
      setIsSaving(false);
    }
  };

  const footer = (
    <div className="flex items-center justify-end gap-3">
      <button
        type="button"
        onClick={onClose}
        className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
      >
        {t('common.cancel', 'Cancel')}
      </button>
      <button
        type="submit"
        form="contact-form"
        disabled={!isValid || isSaving}
        className={clsx(
          'px-4 py-2 rounded-lg font-medium transition-colors',
          isValid && !isSaving
            ? 'bg-brand-600 hover:bg-brand-700 text-white'
            : 'bg-gray-200 text-gray-400 cursor-not-allowed'
        )}
      >
        {isSaving ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : isEditing ? (
          t('common.save', 'Save')
        ) : (
          t('contacts.addContact', 'Add')
        )}
      </button>
    </div>
  );

  return (
    <DraggableDialog
      open={isOpen}
      onClose={onClose}
      title={isEditing
        ? t('contacts.editContact', 'Edit Contact')
        : t('contacts.addNewContact', 'Add New Contact')}
      width="max-w-md"
      minWidth="min-w-[360px]"
      footer={footer}
    >
      <form id="contact-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Name */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('contacts.name', 'Name')} <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('contacts.enterName', 'Enter contact name')}
            className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
            autoFocus
          />
        </div>

        {/* Phone Number */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('contacts.phoneNumber', 'Phone Number')} <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="0912 345 678"
            className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
          />
          {phoneNumber && !isValidVietnamPhoneNumber(phoneNumber) && (
            <p className="text-red-500 text-xs mt-1">
              {t('contacts.invalidPhoneNumber', 'Invalid Vietnam phone number')}
            </p>
          )}
        </div>

        {/* Email */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('contacts.email', 'Email')}
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@example.com"
            className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
          />
        </div>

        {/* Notes */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('contacts.notes', 'Notes')}
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('contacts.notesPlaceholder', 'Optional notes about this contact')}
            rows={2}
            className="w-full px-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent resize-none"
          />
        </div>

        {/* Error */}
        {error && (
          <p className="text-red-500 text-sm">{error}</p>
        )}
      </form>
    </DraggableDialog>
  );
}
