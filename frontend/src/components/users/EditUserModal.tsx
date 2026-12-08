import { useState, useEffect, useRef } from 'react';
import { DraggableDialog } from '../common/DraggableDialog';
import type { User, Gender, AdminUserDetail, AdminUpdateUserRequest } from '../../types';
import { userService } from '../../services/userService';
import { cn } from '../../utils/cn';
import { getServerErrorMessage } from '../../utils/apiError';
import { useAuthStore } from '../../store/authStore';

interface EditUserModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  onSuccess: () => void;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface FormData {
  displayName: string;
  phone: string;
  email: string;
  dateOfBirth: string;
  gender: Gender | '';
  serviceCode: string;
  sipPassword: string;
}

const initialFormData: FormData = {
  displayName: '',
  phone: '',
  email: '',
  dateOfBirth: '',
  gender: '',
  serviceCode: '',
  sipPassword: '',
};

export function EditUserModal({ open, onClose, user, onSuccess, showToast }: EditUserModalProps) {
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  // The extension as loaded, and whether it already has its own SIP password
  const [savedServiceCode, setSavedServiceCode] = useState<{ code: string; hasSipPassword: boolean } | null>(null);
  // Service codes (SIP extensions) are ADMIN only; the server rejects changes from moderators
  const canEditServiceCode = useAuthStore((state) => state.user?.roles.includes('KONNEK_ADMIN') ?? false);

  // Latest callbacks for the fetch below, so a parent re-render does not refetch the user
  const onCloseRef = useRef(onClose);
  const showToastRef = useRef(showToast);
  useEffect(() => {
    onCloseRef.current = onClose;
    showToastRef.current = showToast;
  });

  // Fetch user details when modal opens
  useEffect(() => {
    if (open && user) {
      setIsFetching(true);
      userService.getUserForAdmin(user.id)
        .then((data: AdminUserDetail) => {
          setFormData({
            displayName: data.user.displayName || '',
            phone: data.user.phone || '',
            email: data.user.email || '',
            dateOfBirth: data.user.dateOfBirth || '',
            gender: data.user.gender || '',
            serviceCode: data.serviceCode?.serviceCode || '',
            sipPassword: '',
          });
          setSavedServiceCode(data.serviceCode
            ? { code: data.serviceCode.serviceCode, hasSipPassword: !!data.serviceCode.hasSipPassword }
            : null);
        })
        .catch((error) => {
          console.error('Failed to fetch user details:', error);
          showToastRef.current('error', 'Failed to load user details');
          onCloseRef.current();
        })
        .finally(() => {
          setIsFetching(false);
        });
    }
  }, [open, user]);

  // Reset form when modal closes
  useEffect(() => {
    if (!open) {
      setFormData(initialFormData);
      setSavedServiceCode(null);
      setErrors({});
    }
  }, [open]);

  const handleChange = (field: keyof FormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user types
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof FormData, string>> = {};

    if (!formData.displayName.trim()) {
      newErrors.displayName = 'Display name is required';
    }

    // Validate service code (digits only if provided)
    if (formData.serviceCode && !/^\d*$/.test(formData.serviceCode)) {
      newErrors.serviceCode = 'Service code must contain only digits';
    }

    // Every extension registers with its own SIP password; it can only be kept for the same extension
    const keepsExistingPassword = savedServiceCode?.code === formData.serviceCode && savedServiceCode.hasSipPassword;
    if (canEditServiceCode && formData.serviceCode && !formData.sipPassword && !keepsExistingPassword) {
      newErrors.sipPassword = 'SIP password is required for this extension';
    }

    // Validate email format if provided
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Invalid email format';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!user || !validateForm()) return;

    setIsLoading(true);
    try {
      // The server treats '' as "clear" and an omitted field as "unchanged"
      const request: AdminUpdateUserRequest = {
        displayName: formData.displayName,
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        dateOfBirth: formData.dateOfBirth,
        gender: formData.gender || undefined,
        // Only admins manage extensions; the field is omitted for moderators so it stays untouched
        ...(canEditServiceCode && {
          serviceCode: formData.serviceCode,
          sipPassword: formData.serviceCode && formData.sipPassword ? formData.sipPassword : undefined,
        }),
      };

      await userService.updateUserByAdmin(user.id, request);
      showToast('success', 'User updated successfully');
      onSuccess();
      onClose();
    } catch (error) {
      const message = getServerErrorMessage(error) || 'Failed to update user';
      showToast('error', message);
    } finally {
      setIsLoading(false);
    }
  };

  const footer = (
    <>
      <button
        type="button"
        onClick={onClose}
        disabled={isLoading}
        className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={handleSubmit}
        disabled={isLoading || isFetching}
        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-w-[100px]"
      >
        {isLoading ? 'Saving...' : 'Save Changes'}
      </button>
    </>
  );

  return (
    <DraggableDialog
      open={open}
      onClose={onClose}
      title={`Edit User: ${user?.displayName || ''}`}
      footer={footer}
      width="max-w-lg"
    >
      {isFetching ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
            <p className="mt-3 text-sm text-gray-600">Loading user details...</p>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }} className="space-y-4">
          {/* Display Name */}
          <div>
            <label htmlFor="displayName" className="block text-sm font-medium text-gray-700 mb-1">
              Display Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="displayName"
              value={formData.displayName}
              onChange={(e) => handleChange('displayName', e.target.value)}
              className={cn(
                'w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500',
                errors.displayName ? 'border-red-300' : 'border-gray-300'
              )}
              placeholder="Enter display name"
            />
            {errors.displayName && (
              <p className="mt-1 text-sm text-red-600">{errors.displayName}</p>
            )}
          </div>

          {/* Phone */}
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
              Phone
            </label>
            <input
              type="tel"
              id="phone"
              value={formData.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Enter phone number"
            />
          </div>

          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              id="email"
              value={formData.email}
              onChange={(e) => handleChange('email', e.target.value)}
              className={cn(
                'w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500',
                errors.email ? 'border-red-300' : 'border-gray-300'
              )}
              placeholder="Enter email address"
            />
            {errors.email ? (
              <p className="mt-1 text-sm text-red-600">{errors.email}</p>
            ) : (
              <p className="mt-1 text-xs text-gray-500">
                Changes the email on the Konnek profile only; the Keycloak login email stays the same.
              </p>
            )}
          </div>

          {/* Date of Birth */}
          <div>
            <label htmlFor="dateOfBirth" className="block text-sm font-medium text-gray-700 mb-1">
              Date of Birth
            </label>
            <input
              type="date"
              id="dateOfBirth"
              value={formData.dateOfBirth}
              onChange={(e) => handleChange('dateOfBirth', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Gender */}
          <div>
            <label htmlFor="gender" className="block text-sm font-medium text-gray-700 mb-1">
              Gender
            </label>
            <select
              id="gender"
              value={formData.gender}
              onChange={(e) => handleChange('gender', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Select gender</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          {/* Service Code (ADMIN only) */}
          {canEditServiceCode && (
          <div>
            <label htmlFor="serviceCode" className="block text-sm font-medium text-gray-700 mb-1">
              Service Code (Phone Extension)
            </label>
            <input
              type="text"
              id="serviceCode"
              value={formData.serviceCode}
              onChange={(e) => {
                // Only allow digits
                const value = e.target.value.replace(/\D/g, '');
                handleChange('serviceCode', value);
              }}
              className={cn(
                'w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500',
                errors.serviceCode ? 'border-red-300' : 'border-gray-300'
              )}
              placeholder="Enter service code (digits only)"
            />
            {errors.serviceCode && (
              <p className="mt-1 text-sm text-red-600">{errors.serviceCode}</p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              Leave empty to revoke service code assignment
            </p>
          </div>
          )}

          {/* SIP password (per extension, write-only) */}
          {canEditServiceCode && formData.serviceCode && (
            <div>
              <label htmlFor="sipPassword" className="block text-sm font-medium text-gray-700 mb-1">
                SIP Password
              </label>
              <input
                type="password"
                id="sipPassword"
                autoComplete="new-password"
                value={formData.sipPassword}
                onChange={(e) => handleChange('sipPassword', e.target.value)}
                className={cn(
                  'w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500',
                  errors.sipPassword ? 'border-red-300' : 'border-gray-300'
                )}
                placeholder={
                  savedServiceCode?.code === formData.serviceCode && savedServiceCode.hasSipPassword
                    ? 'Leave empty to keep the current password'
                    : "Enter this extension's SIP password"
                }
              />
              {errors.sipPassword && (
                <p className="mt-1 text-sm text-red-600">{errors.sipPassword}</p>
              )}
              <p className="mt-1 text-xs text-gray-500">
                Stored encrypted and only sent to this user&apos;s own web client.
              </p>
            </div>
          )}
        </form>
      )}
    </DraggableDialog>
  );
}
