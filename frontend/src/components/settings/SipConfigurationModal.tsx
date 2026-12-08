import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DraggableDialog } from '../common/DraggableDialog';
import { Input } from '../common/Input';
import { Textarea } from '../common/Textarea';
import { Button } from '../common/Button';
import { sipService } from '@/services/sipService';
import type { SipConfiguration, SipConfigurationRequest } from '@/services/sipService';
import { useToast } from '../common/ToastContextValue';
import { getServerErrorMessage } from '../../utils/apiError';

interface SipConfigurationModalProps {
  open: boolean;
  onClose: () => void;
  existingConfig: SipConfiguration | null;
}

interface FormData {
  name: string;
  sipDomain: string;
  wsServer: string;
  description: string;
}

/** Host name or IP address with an optional port, e.g. pbx.example.com or 10.0.0.5:5060 */
const SIP_DOMAIN_PATTERN = /^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(:\d{1,5})?$/;

/** Older configurations may hold a full SIP URI ("sip:user@domain"); the form edits only its domain. */
function toSipDomain(value: string | undefined): string {
  if (!value) return '';
  const withoutScheme = value.trim().replace(/^sips?:/i, '');
  const at = withoutScheme.lastIndexOf('@');
  return at >= 0 ? withoutScheme.slice(at + 1) : withoutScheme;
}

export function SipConfigurationModal({ open, onClose, existingConfig }: SipConfigurationModalProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormData>({
    defaultValues: {
      name: '',
      sipDomain: '',
      wsServer: '',
      description: '',
    },
  });

  // Reset the react-hook-form store when the modal opens with existing config
  useEffect(() => {
    if (open) {
      reset({
        name: existingConfig?.name || '',
        sipDomain: toSipDomain(existingConfig?.sipUri),
        wsServer: existingConfig?.wsServer || '',
        description: existingConfig?.description || '',
      });
    }
  }, [open, existingConfig, reset]);

  const saveMutation = useMutation({
    mutationFn: (data: SipConfigurationRequest) => sipService.saveConfiguration(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sip-configuration'] });
      showToast('success', 'SIP configuration saved successfully');
      onClose();
    },
    onError: (error) => {
      const message = getServerErrorMessage(error) || 'Failed to save SIP configuration';
      showToast('error', message);
    },
  });

  const onSubmit = (data: FormData) => {
    const request: SipConfigurationRequest = {
      name: data.name.trim(),
      sipUri: data.sipDomain.trim(),
      wsServer: data.wsServer.trim(),
      description: data.description.trim() || undefined,
    };
    saveMutation.mutate(request);
  };

  const isEditing = !!existingConfig;

  return (
    <DraggableDialog
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit SIP Configuration' : 'Configure SIP'}
      width="max-w-xl"
      footer={
        <>
          <Button variant="default" onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit(onSubmit)}
            loading={saveMutation.isPending}
          >
            {saveMutation.isPending ? 'Saving...' : 'Save Configuration'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Configuration Name"
          placeholder="e.g., Production SIP Server"
          error={errors.name?.message}
          required
          {...register('name', {
            required: 'Name is required',
            maxLength: { value: 255, message: 'Name must be at most 255 characters' },
          })}
        />

        <Input
          label="SIP Domain"
          placeholder="e.g., pbx.example.com"
          error={errors.sipDomain?.message}
          helperText="Domain the extensions register on; each user signs in with their own extension and password (Users → Edit user)"
          required
          {...register('sipDomain', {
            required: 'SIP domain is required',
            maxLength: { value: 255, message: 'SIP domain must be at most 255 characters' },
            pattern: { value: SIP_DOMAIN_PATTERN, message: 'Enter a host name or IP address, optionally with :port' },
          })}
        />

        <Input
          label="WebSocket Server"
          placeholder="e.g., wss://domain.com:8089/ws"
          error={errors.wsServer?.message}
          helperText="WebSocket URL for SIP signaling"
          required
          {...register('wsServer', {
            required: 'WebSocket server is required',
            maxLength: { value: 500, message: 'WebSocket server must be at most 500 characters' },
          })}
        />

        <Textarea
          label="Description"
          placeholder="Optional notes about this configuration..."
          error={errors.description?.message}
          rows={3}
          {...register('description', {
            maxLength: { value: 500, message: 'Description must be at most 500 characters' },
          })}
        />
      </form>
    </DraggableDialog>
  );
}
