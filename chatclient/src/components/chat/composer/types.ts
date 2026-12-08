export type AttachedFileType = 'image' | 'video' | 'audio' | 'file';

export interface AttachedFile {
  id: string;
  file: File;
  preview?: string;
  type: AttachedFileType;
  uploadProgress?: number;
  uploadError?: string;
}
