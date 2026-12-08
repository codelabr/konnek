import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Tag, Edit2, Trash2, GripVertical, Check, Plus } from 'lucide-react';
import { DraggableDialog } from '../common/DraggableDialog';
import { useClassificationStore } from '../../store/classificationStore';
import { useToastStore } from '../../store/toastStore';
import { CreateClassificationModal } from './CreateClassificationModal';
import type { Classification } from '../../types/classification';
import { getErrorMessage } from '../../utils/apiError';

// Predefined color palette
const COLOR_PALETTE = [
  '#6366F1', // Indigo
  '#8B5CF6', // Violet
  '#EC4899', // Pink
  '#EF4444', // Red
  '#F97316', // Orange
  '#EAB308', // Yellow
  '#22C55E', // Green
  '#14B8A6', // Teal
  '#06B6D4', // Cyan
  '#3B82F6', // Blue
  '#6B7280', // Gray
  '#1F2937', // Dark gray
];

interface ClassificationManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface EditingState {
  id: number;
  name: string;
  color: string;
}

export function ClassificationManagementModal({
  isOpen,
  onClose,
}: ClassificationManagementModalProps) {
  const { t } = useTranslation();
  const [editingItem, setEditingItem] = useState<EditingState | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [draggedItem, setDraggedItem] = useState<Classification | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  const classifications = useClassificationStore((state) => state.classifications);
  const fetchClassifications = useClassificationStore((state) => state.fetchClassifications);
  const updateClassification = useClassificationStore((state) => state.updateClassification);
  const deleteClassification = useClassificationStore((state) => state.deleteClassification);
  const reorderClassifications = useClassificationStore((state) => state.reorderClassifications);
  const addToast = useToastStore((state) => state.addToast);

  // Opening the modal starts from a clean state (adjusting state during render)
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setEditingItem(null);
      setDeletingId(null);
    }
  }

  // Fetch classifications when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchClassifications().catch(console.error);
    }
  }, [isOpen, fetchClassifications]);

  // Focus edit input when entering edit mode
  useEffect(() => {
    if (editingItem) {
      setTimeout(() => editInputRef.current?.focus(), 50);
    }
  }, [editingItem]);

  const handleStartEdit = (classification: Classification) => {
    setEditingItem({
      id: classification.id,
      name: classification.name,
      color: classification.color,
    });
    setDeletingId(null);
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;

    const trimmedName = editingItem.name.trim();
    if (!trimmedName) {
      addToast({ type: 'error', message: t('classification.errorNameRequired') });
      return;
    }

    try {
      await updateClassification(editingItem.id, trimmedName, editingItem.color);
      addToast({ type: 'success', message: t('classification.updated') });
      setEditingItem(null);
    } catch (error) {
      const message = getErrorMessage(error) || t('common.error');
      if (message.includes('already exists')) {
        addToast({ type: 'error', message: t('classification.errorNameExists') });
      } else {
        addToast({ type: 'error', message });
      }
    }
  };

  const handleDelete = async (id: number) => {
    if (deletingId !== id) {
      setDeletingId(id);
      return;
    }

    try {
      await deleteClassification(id);
      addToast({ type: 'success', message: t('classification.deleted') });
      setDeletingId(null);
    } catch {
      addToast({ type: 'error', message: t('common.error') });
    }
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, classification: Classification) => {
    setDraggedItem(classification);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = async (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (!draggedItem) return;

    const currentIndex = classifications.findIndex((c) => c.id === draggedItem.id);
    if (currentIndex === targetIndex) {
      setDraggedItem(null);
      setDragOverIndex(null);
      return;
    }

    // Create new order
    const newOrder = [...classifications];
    newOrder.splice(currentIndex, 1);
    newOrder.splice(targetIndex, 0, draggedItem);

    const orderedIds = newOrder.map((c) => c.id);

    try {
      await reorderClassifications(orderedIds);
      addToast({ type: 'success', message: t('classification.reordered') });
    } catch {
      addToast({ type: 'error', message: t('common.error') });
    }

    setDraggedItem(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOverIndex(null);
  };

  const headerContent = (
    <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center">
          <Tag className="w-5 h-5 text-brand-600" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 select-none">
          {t('classification.manageTitle')}
        </h2>
      </div>
      <button
        onClick={onClose}
        className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
      >
        <X className="w-5 h-5 text-gray-500" />
      </button>
    </div>
  );

  const footerContent = classifications.length > 0 ? (
    <div className="px-6 py-4 border-t border-gray-200">
      <button
        onClick={() => setShowCreateModal(true)}
        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
      >
        <Plus className="w-4 h-4" />
        <span>{t('classification.createNew')}</span>
      </button>
    </div>
  ) : null;

  return (
    <>
      <DraggableDialog
        open={isOpen}
        onClose={onClose}
        renderHeader={headerContent}
        renderFooter={footerContent}
        width="max-w-md"
        height="max-h-[80vh]"
        noPadding
      >
        {classifications.length === 0 ? (
          <div className="text-center py-8 px-4">
            <Tag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 mb-4">{t('classification.noClassificationsYet')}</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 rounded-lg transition-colors"
            >
              {t('classification.createFirst')}
            </button>
          </div>
        ) : (
          <div className="space-y-2 p-4">
            {classifications.map((classification, index) => (
              <div
                key={classification.id}
                draggable={!editingItem}
                onDragStart={(e) => handleDragStart(e, classification)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${
                  dragOverIndex === index
                    ? 'border-brand-400 bg-brand-50'
                    : draggedItem?.id === classification.id
                    ? 'opacity-50 border-gray-200 bg-gray-50'
                    : 'border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                {/* Drag handle */}
                <div className="cursor-grab text-gray-400 hover:text-gray-600">
                  <GripVertical className="w-4 h-4" />
                </div>

                {editingItem?.id === classification.id ? (
                  // Edit mode
                  <>
                    <div className="flex-1 flex items-center gap-2">
                      {/* Color picker dropdown */}
                      <div className="relative group">
                        <button
                          type="button"
                          className="w-6 h-6 rounded-full ring-2 ring-offset-1 ring-gray-300"
                          style={{ backgroundColor: editingItem.color }}
                        />
                        <div className="absolute left-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg p-2 hidden group-hover:grid grid-cols-6 gap-1 z-10 w-max">
                          {COLOR_PALETTE.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setEditingItem({ ...editingItem, color: c })}
                              className={`w-5 h-5 rounded-full ${
                                editingItem.color === c ? 'ring-2 ring-offset-1 ring-brand-500' : ''
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>
                      <input
                        ref={editInputRef}
                        type="text"
                        value={editingItem.name}
                        onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveEdit();
                          if (e.key === 'Escape') setEditingItem(null);
                        }}
                        className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-brand-500"
                        maxLength={50}
                      />
                    </div>
                    <button
                      onClick={handleSaveEdit}
                      className="p-1.5 text-green-600 hover:bg-green-50 rounded transition-colors"
                      title={t('common.save')}
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setEditingItem(null)}
                      className="p-1.5 text-gray-500 hover:bg-gray-100 rounded transition-colors"
                      title={t('common.cancel')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  // View mode
                  <>
                    <div
                      className="w-4 h-4 rounded-full flex-shrink-0"
                      style={{ backgroundColor: classification.color }}
                    />
                    <span className="flex-1 text-sm text-gray-700 truncate">
                      {classification.name}
                    </span>
                    <button
                      onClick={() => handleStartEdit(classification)}
                      className="p-1.5 text-gray-500 hover:bg-gray-100 rounded transition-colors"
                      title={t('common.edit')}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(classification.id)}
                      className={`p-1.5 rounded transition-colors ${
                        deletingId === classification.id
                          ? 'text-white bg-red-500 hover:bg-red-600'
                          : 'text-gray-500 hover:bg-red-50 hover:text-red-600'
                      }`}
                      title={deletingId === classification.id ? t('common.confirmDelete') : t('common.delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </DraggableDialog>

      {/* Create Classification Modal */}
      <CreateClassificationModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
      />
    </>
  );
}
