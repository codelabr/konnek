import axios, { type AxiosProgressEvent } from 'axios';
import { getHttpStatus } from '../utils/apiError';
import { getApiBaseUrl } from './axiosConfig';

export interface UploadResult {
  mediaId: number;
  filename: string;
  size: number;
  url: string;
}

interface PresignedUpload {
  uploadUrl: string;
  storageKey: string;
  method: 'PUT';
  headers: Record<string, string>;
}

// null = not tried yet; false = the backend has presigned uploads disabled (404), use multipart from then on
let presignedUploadsAvailable: boolean | null = null;

function toProgressHandler(onProgress?: (progress: number) => void) {
  return (progressEvent: AxiosProgressEvent) => {
    if (progressEvent.total && onProgress) {
      onProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
    }
  };
}

export const mediaApi = {
  /**
   * Uploads a file for a room. Preferred path: the backend checks membership/size/quota and returns a presigned
   * URL, the browser PUTs the bytes straight to storage, then the backend registers the upload. Falls back to
   * the multipart /upload endpoint when presigned uploads are disabled.
   */
  uploadFile: async (
    file: File | Blob,
    roomId: number,
    onProgress?: (progress: number) => void
  ): Promise<UploadResult> => {
    // Handle Blob by converting to File with proper name
    if (file instanceof Blob && !(file instanceof File)) {
      const extension = file.type.includes('webm') ? 'webm' : 'audio';
      file = new File([file], `audio-${Date.now()}.${extension}`, { type: file.type });
    }
    const namedFile = file as File;

    if (presignedUploadsAvailable !== false) {
      let presigned: PresignedUpload | null = null;
      try {
        const response = await axios.post<PresignedUpload>(`${getApiBaseUrl()}/api/media/upload-url`, {
          roomId,
          filename: namedFile.name,
          size: namedFile.size,
          contentType: namedFile.type || 'application/octet-stream',
        }, { withCredentials: true });
        presigned = response.data;
        presignedUploadsAvailable = true;
      } catch (error) {
        if (getHttpStatus(error) !== 404) {
          throw error;
        }
        presignedUploadsAvailable = false;
      }

      if (presigned) {
        // The signature authorizes this request; no cookies needed. Content-Type is part of the signature.
        await axios.put(presigned.uploadUrl, namedFile, {
          headers: presigned.headers,
          withCredentials: false,
          onUploadProgress: toProgressHandler(onProgress),
        });
        const completed = await axios.post<UploadResult>(`${getApiBaseUrl()}/api/media/upload/complete`, {
          storageKey: presigned.storageKey,
        }, { withCredentials: true });
        return completed.data;
      }
    }

    const formData = new FormData();
    formData.append('file', namedFile);
    formData.append('roomId', roomId.toString());

    // Use raw axios for multipart upload with cookie-based auth
    const response = await axios.post(`${getApiBaseUrl()}/api/media/upload`, formData, {
      withCredentials: true, // Include cookies for authentication
      onUploadProgress: toProgressHandler(onProgress),
    });

    return response.data;
  },

  getMediaUrl: (mediaId: number | string): string => {
    return `${getApiBaseUrl()}/api/media/${mediaId}/download`;
  },

  getThumbnailUrl: (mediaId: number | string): string => {
    return `${getApiBaseUrl()}/api/media/${mediaId}/thumbnail`;
  },

  getRoomPhotos: async (roomId: number, page: number = 0, size: number = 9): Promise<GroupedMediaResponse> => {
    const response = await axios.get(`${getApiBaseUrl()}/api/media/room/${roomId}/photos`, {
      params: { page, size },
      withCredentials: true, // Include cookies for authentication
    });
    return response.data;
  },

  getRoomFiles: async (roomId: number, page: number = 0, size: number = 5): Promise<GroupedMediaResponse> => {
    const response = await axios.get(`${getApiBaseUrl()}/api/media/room/${roomId}/files`, {
      params: { page, size },
      withCredentials: true, // Include cookies for authentication
    });
    return response.data;
  },

  getRoomMediaCounts: async (roomId: number): Promise<{ photos: number; files: number; links: number }> => {
    const response = await axios.get(`${getApiBaseUrl()}/api/media/room/${roomId}/counts`, {
      withCredentials: true, // Include cookies for authentication
    });
    return response.data;
  },

  getRoomLinks: async (roomId: number, page: number = 0, size: number = 10): Promise<SharedLinksResponse> => {
    const response = await axios.get(`${getApiBaseUrl()}/api/media/room/${roomId}/links`, {
      params: { page, size },
      withCredentials: true, // Include cookies for authentication
    });
    return response.data;
  },
};

export interface SharedMediaItem {
  id: number;
  filename: string;
  mimeType: string;
  size: number;
  url: string;
  thumbnailUrl?: string;
  uploadedAt: string;
  uploaderId: number;
  uploaderName: string;
}

export interface MediaGroup {
  dateLabel: string;  // "Hôm nay", "Yesterday", "15 tháng 1, 2025", etc.
  date: string;       // ISO date string for sorting
  items: SharedMediaItem[];
}

export interface GroupedMediaResponse {
  groups: MediaGroup[];
  totalElements: number;
  totalPages: number;
  currentPage: number;
  hasMore: boolean;
}

export interface SharedLinkItem {
  url: string;
  messageId: number;
  sharedAt: string;
  sharedById: number;
  sharedByName: string;
}

export interface SharedLinksResponse {
  content: SharedLinkItem[];
  totalElements: number;
  totalPages: number;
  currentPage: number;
  hasMore: boolean;
}
