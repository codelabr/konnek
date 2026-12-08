import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Image, FileText, Loader2, Play } from 'lucide-react';
import { clsx } from 'clsx';
import axios from 'axios';
import { mediaApi, type SharedMediaItem, type MediaGroup } from '../../api/mediaApi';

interface SharedMediaSectionProps {
  roomId: number;
}

// Extended type to include blob URL for authenticated display
interface SharedMediaItemWithBlobUrl extends SharedMediaItem {
  blobUrl?: string;
}

// Extended type for grouped media with blob URLs
interface MediaGroupWithBlobUrls extends Omit<MediaGroup, 'items'> {
  items: SharedMediaItemWithBlobUrl[];
}

export function SharedMediaSection({ roomId }: SharedMediaSectionProps) {
  const { t } = useTranslation();

  // Photos state (grouped by date)
  const [photoGroups, setPhotoGroups] = useState<MediaGroupWithBlobUrls[]>([]);
  const [photosExpanded, setPhotosExpanded] = useState(false);
  const [photosPage, setPhotosPage] = useState(0);
  const [photosHasMore, setPhotosHasMore] = useState(false);
  const [photosTotal, setPhotosTotal] = useState(0);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [loadingMorePhotos, setLoadingMorePhotos] = useState(false);

  // Files state (grouped by date)
  const [fileGroups, setFileGroups] = useState<MediaGroupWithBlobUrls[]>([]);
  const [filesExpanded, setFilesExpanded] = useState(false);
  const [filesPage, setFilesPage] = useState(0);
  const [filesHasMore, setFilesHasMore] = useState(false);
  const [filesTotal, setFilesTotal] = useState(0);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingMoreFiles, setLoadingMoreFiles] = useState(false);

  // Helper to check if item is a video
  const isVideo = (item: SharedMediaItem) => item.mimeType?.startsWith('video/');

  // Helper to fetch authenticated blob URL for an image or video thumbnail
  const fetchMediaBlobUrl = async (item: SharedMediaItem): Promise<SharedMediaItemWithBlobUrl> => {
    try {
      // For videos with thumbnails, fetch the thumbnail; otherwise fetch the full media
      const url = isVideo(item) && item.thumbnailUrl
        ? mediaApi.getThumbnailUrl(item.id)
        : mediaApi.getMediaUrl(item.id);

      const response = await axios.get(url, {
        withCredentials: true,
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(response.data);
      return { ...item, blobUrl };
    } catch (error) {
      console.error('Failed to fetch media:', error);
      return item;
    }
  };

  // Helper to merge new groups with existing groups
  const mergeGroups = (
    existing: MediaGroupWithBlobUrls[],
    newGroups: MediaGroupWithBlobUrls[]
  ): MediaGroupWithBlobUrls[] => {
    const merged = [...existing];
    for (const newGroup of newGroups) {
      const existingGroup = merged.find((g) => g.date === newGroup.date);
      if (existingGroup) {
        existingGroup.items = [...existingGroup.items, ...newGroup.items];
      } else {
        merged.push(newGroup);
      }
    }
    return merged;
  };

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      photoGroups.forEach((group) => {
        group.items.forEach((photo) => {
          if (photo.blobUrl) {
            URL.revokeObjectURL(photo.blobUrl);
          }
        });
      });
    };
  }, []);

  // Load initial photos and files
  useEffect(() => {
    const loadInitialMedia = async () => {
      setLoadingPhotos(true);
      setLoadingFiles(true);

      try {
        const [photosRes, filesRes] = await Promise.all([
          mediaApi.getRoomPhotos(roomId, 0, 6),
          mediaApi.getRoomFiles(roomId, 0, 5),
        ]);

        // Fetch blob URLs for all items in all groups
        const photoGroupsWithBlobs: MediaGroupWithBlobUrls[] = await Promise.all(
          photosRes.groups.map(async (group) => ({
            ...group,
            items: await Promise.all(group.items.map(fetchMediaBlobUrl)),
          }))
        );

        setPhotoGroups(photoGroupsWithBlobs);
        setPhotosHasMore(photosRes.hasMore);
        setPhotosTotal(photosRes.totalElements);
        setPhotosPage(0);

        setFileGroups(filesRes.groups);
        setFilesHasMore(filesRes.hasMore);
        setFilesTotal(filesRes.totalElements);
        setFilesPage(0);
      } catch (error) {
        console.error('Failed to load shared media:', error);
      } finally {
        setLoadingPhotos(false);
        setLoadingFiles(false);
      }
    };

    loadInitialMedia();
  }, [roomId]);

  // Load more photos
  const handleLoadMorePhotos = async () => {
    if (loadingMorePhotos || !photosHasMore) return;

    setLoadingMorePhotos(true);
    try {
      const nextPage = photosPage + 1;
      const res = await mediaApi.getRoomPhotos(roomId, nextPage, 6);

      // Fetch blob URLs for new items
      const newGroupsWithBlobs: MediaGroupWithBlobUrls[] = await Promise.all(
        res.groups.map(async (group) => ({
          ...group,
          items: await Promise.all(group.items.map(fetchMediaBlobUrl)),
        }))
      );

      setPhotoGroups(prev => mergeGroups(prev, newGroupsWithBlobs));
      setPhotosHasMore(res.hasMore);
      setPhotosPage(nextPage);
    } catch (error) {
      console.error('Failed to load more photos:', error);
    } finally {
      setLoadingMorePhotos(false);
    }
  };

  // Load more files
  const handleLoadMoreFiles = async () => {
    if (loadingMoreFiles || !filesHasMore) return;

    setLoadingMoreFiles(true);
    try {
      const nextPage = filesPage + 1;
      const res = await mediaApi.getRoomFiles(roomId, nextPage, 5);
      setFileGroups(prev => mergeGroups(prev, res.groups));
      setFilesHasMore(res.hasMore);
      setFilesPage(nextPage);
    } catch (error) {
      console.error('Failed to load more files:', error);
    } finally {
      setLoadingMoreFiles(false);
    }
  };

  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Handle file download with authentication
  const handleFileDownload = async (e: React.MouseEvent, file: SharedMediaItem) => {
    e.preventDefault();
    try {
      const response = await axios.get(mediaApi.getMediaUrl(file.id), {
        withCredentials: true,
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = file.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (error) {
      console.error('Failed to download file:', error);
    }
  };

  return (
    <div className="space-y-4">
      {/* Photos Section */}
      <div>
        <button
          onClick={() => setPhotosExpanded(!photosExpanded)}
          className="flex items-center gap-2 w-full text-left py-2 hover:bg-gray-50 rounded-lg transition-colors"
        >
          {photosExpanded ? (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-gray-500" />
          )}
          <Image className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">
            {t('userProfile.sharedPhotosVideos')}
          </span>
          <span className="text-xs text-gray-400">({photosTotal})</span>
        </button>

        <div className={clsx(
          'grid transition-[grid-template-rows] duration-300 ease-out',
          photosExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}>
          <div className="overflow-hidden">
            <div className="mt-2">
              {loadingPhotos ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                </div>
              ) : photoGroups.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-4">
                  {t('userProfile.noSharedPhotosVideos')}
                </p>
              ) : (
                <>
                  <div className="space-y-4">
                    {photoGroups.map((group) => (
                      <div key={group.date}>
                        <p className="text-xs font-medium text-gray-500 mb-2">
                          {group.dateLabel}
                        </p>
                        <div className="grid grid-cols-3 gap-1">
                          {group.items.map((media) => (
                            <a
                              key={media.id}
                              href={mediaApi.getMediaUrl(media.id)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="relative aspect-square bg-gray-100 rounded overflow-hidden hover:opacity-80 transition-opacity"
                            >
                              {media.blobUrl ? (
                                <>
                                  <img
                                    src={media.blobUrl}
                                    alt={media.filename}
                                    className="w-full h-full object-cover"
                                  />
                                  {isVideo(media) && (
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                                      <div className="w-8 h-8 rounded-full bg-black/60 flex items-center justify-center">
                                        <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                                      </div>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                                </div>
                              )}
                            </a>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {photosHasMore && (
                    <button
                      onClick={handleLoadMorePhotos}
                      disabled={loadingMorePhotos}
                      className="w-full mt-2 py-2 text-sm text-brand-600 hover:bg-brand-50 rounded-lg transition-colors disabled:opacity-50"
                    >
                      {loadingMorePhotos ? (
                        <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                      ) : (
                        t('userProfile.loadMorePhotosVideos')
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Files Section */}
      <div>
        <button
          onClick={() => setFilesExpanded(!filesExpanded)}
          className="flex items-center gap-2 w-full text-left py-2 hover:bg-gray-50 rounded-lg transition-colors"
        >
          {filesExpanded ? (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-gray-500" />
          )}
          <FileText className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">
            {t('userProfile.sharedFiles')}
          </span>
          <span className="text-xs text-gray-400">({filesTotal})</span>
        </button>

        <div className={clsx(
          'grid transition-[grid-template-rows] duration-300 ease-out',
          filesExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        )}>
          <div className="overflow-hidden">
            <div className="mt-2">
              {loadingFiles ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                </div>
              ) : fileGroups.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-4">
                  {t('userProfile.noSharedFiles')}
                </p>
              ) : (
                <>
                  <div className="space-y-4">
                    {fileGroups.map((group) => (
                      <div key={group.date}>
                        <p className="text-xs font-medium text-gray-500 mb-2">
                          {group.dateLabel}
                        </p>
                        <div className="space-y-1">
                          {group.items.map((file) => (
                            <button
                              key={file.id}
                              onClick={(e) => handleFileDownload(e, file)}
                              className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-lg transition-colors w-full text-left"
                            >
                              <div className="w-10 h-10 bg-gray-100 rounded flex items-center justify-center flex-shrink-0">
                                <FileText className="w-5 h-5 text-gray-400" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-900 truncate">
                                  {file.filename}
                                </p>
                                <p className="text-xs text-gray-400">
                                  {formatFileSize(file.size)}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {filesHasMore && (
                    <button
                      onClick={handleLoadMoreFiles}
                      disabled={loadingMoreFiles}
                      className="w-full mt-2 py-2 text-sm text-brand-600 hover:bg-brand-50 rounded-lg transition-colors disabled:opacity-50"
                    >
                      {loadingMoreFiles ? (
                        <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                      ) : (
                        t('userProfile.loadMoreFiles')
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
