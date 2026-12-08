import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Image, FileText, Link2, Loader2, ExternalLink, Play } from 'lucide-react';
import axios from 'axios';
import { mediaApi, type SharedMediaItem, type SharedLinkItem, type MediaGroup } from '../../api/mediaApi';

// Extended type to include blob URL for authenticated display
interface SharedMediaItemWithBlobUrl extends SharedMediaItem {
  blobUrl?: string;
}

// Extended type for grouped media with blob URLs
interface MediaGroupWithBlobUrls extends Omit<MediaGroup, 'items'> {
  items: SharedMediaItemWithBlobUrl[];
}

interface RoomSharedMediaProps {
  roomId: number;
}

/** Collapsible photos/videos, files and links shared in a room (used by the room info panels). */
export function RoomSharedMedia({ roomId }: RoomSharedMediaProps) {
  const { t } = useTranslation();

  // Shared media state (grouped by date)
  const [photoGroups, setPhotoGroups] = useState<MediaGroupWithBlobUrls[]>([]);
  const [photosExpanded, setPhotosExpanded] = useState(false);
  const [photosPage, setPhotosPage] = useState(0);
  const [photosHasMore, setPhotosHasMore] = useState(false);
  const [photosTotal, setPhotosTotal] = useState(0);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [loadingMorePhotos, setLoadingMorePhotos] = useState(false);

  const [fileGroups, setFileGroups] = useState<MediaGroupWithBlobUrls[]>([]);
  const [filesExpanded, setFilesExpanded] = useState(false);
  const [filesPage, setFilesPage] = useState(0);
  const [filesHasMore, setFilesHasMore] = useState(false);
  const [filesTotal, setFilesTotal] = useState(0);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingMoreFiles, setLoadingMoreFiles] = useState(false);

  const [links, setLinks] = useState<SharedLinkItem[]>([]);
  const [linksExpanded, setLinksExpanded] = useState(false);
  const [linksPage, setLinksPage] = useState(0);
  const [linksHasMore, setLinksHasMore] = useState(false);
  const [linksTotal, setLinksTotal] = useState(0);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [loadingMoreLinks, setLoadingMoreLinks] = useState(false);

  // Load media counts on mount
  useEffect(() => {
    const loadCounts = async () => {
      try {
        const counts = await mediaApi.getRoomMediaCounts(roomId);
        setPhotosTotal(counts.photos);
        setFilesTotal(counts.files);
        setLinksTotal(counts.links);
      } catch (error) {
        console.error('Failed to load media counts:', error);
      }
    };
    loadCounts();
  }, [roomId]);

  // Helper to check if item is a video
  const isVideo = (item: SharedMediaItem) => item.mimeType?.startsWith('video/');

  // Helper to fetch authenticated blob URL for an image or video thumbnail
  const fetchImageBlobUrl = async (item: SharedMediaItem): Promise<SharedMediaItemWithBlobUrl> => {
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
      console.error('Failed to fetch image:', error);
      return item;
    }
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

  // Load photos when expanded
  useEffect(() => {
    if (!photosExpanded || photoGroups.length > 0) return;

    const loadPhotos = async () => {
      setLoadingPhotos(true);
      try {
        const res = await mediaApi.getRoomPhotos(roomId, 0, 6);
        // Fetch blob URLs for all items in all groups
        const groupsWithBlobs: MediaGroupWithBlobUrls[] = await Promise.all(
          res.groups.map(async (group) => ({
            ...group,
            items: await Promise.all(group.items.map(fetchImageBlobUrl)),
          }))
        );
        setPhotoGroups(groupsWithBlobs);
        setPhotosHasMore(res.hasMore);
        setPhotosTotal(res.totalElements);
        setPhotosPage(0);
      } catch (error) {
        console.error('Failed to load photos:', error);
      } finally {
        setLoadingPhotos(false);
      }
    };
    loadPhotos();
  }, [photosExpanded, roomId]);

  // Load files when expanded
  useEffect(() => {
    if (!filesExpanded || fileGroups.length > 0) return;

    const loadFiles = async () => {
      setLoadingFiles(true);
      try {
        const res = await mediaApi.getRoomFiles(roomId, 0, 5);
        // Files don't need blob URLs for thumbnails
        setFileGroups(res.groups);
        setFilesHasMore(res.hasMore);
        setFilesTotal(res.totalElements);
        setFilesPage(0);
      } catch (error) {
        console.error('Failed to load files:', error);
      } finally {
        setLoadingFiles(false);
      }
    };
    loadFiles();
  }, [filesExpanded, roomId]);

  // Load links when expanded
  useEffect(() => {
    if (!linksExpanded || links.length > 0) return;

    const loadLinks = async () => {
      setLoadingLinks(true);
      try {
        const res = await mediaApi.getRoomLinks(roomId, 0, 10);
        setLinks(res.content);
        setLinksHasMore(res.hasMore);
        setLinksTotal(res.totalElements);
        setLinksPage(0);
      } catch (error) {
        console.error('Failed to load links:', error);
      } finally {
        setLoadingLinks(false);
      }
    };
    loadLinks();
  }, [linksExpanded, roomId]);

  // Helper to merge new groups with existing groups
  const mergeGroups = (
    existing: MediaGroupWithBlobUrls[],
    newGroups: MediaGroupWithBlobUrls[]
  ): MediaGroupWithBlobUrls[] => {
    const merged = [...existing];
    for (const newGroup of newGroups) {
      const existingGroup = merged.find((g) => g.date === newGroup.date);
      if (existingGroup) {
        // Add items to existing group
        existingGroup.items = [...existingGroup.items, ...newGroup.items];
      } else {
        // Add new group
        merged.push(newGroup);
      }
    }
    return merged;
  };

  // Load more handlers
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
          items: await Promise.all(group.items.map(fetchImageBlobUrl)),
        }))
      );
      setPhotoGroups((prev) => mergeGroups(prev, newGroupsWithBlobs));
      setPhotosHasMore(res.hasMore);
      setPhotosPage(nextPage);
    } catch (error) {
      console.error('Failed to load more photos:', error);
    } finally {
      setLoadingMorePhotos(false);
    }
  };

  const handleLoadMoreFiles = async () => {
    if (loadingMoreFiles || !filesHasMore) return;
    setLoadingMoreFiles(true);
    try {
      const nextPage = filesPage + 1;
      const res = await mediaApi.getRoomFiles(roomId, nextPage, 5);
      setFileGroups((prev) => mergeGroups(prev, res.groups));
      setFilesHasMore(res.hasMore);
      setFilesPage(nextPage);
    } catch (error) {
      console.error('Failed to load more files:', error);
    } finally {
      setLoadingMoreFiles(false);
    }
  };

  const handleLoadMoreLinks = async () => {
    if (loadingMoreLinks || !linksHasMore) return;
    setLoadingMoreLinks(true);
    try {
      const nextPage = linksPage + 1;
      const res = await mediaApi.getRoomLinks(roomId, nextPage, 10);
      setLinks((prev) => [...prev, ...res.content]);
      setLinksHasMore(res.hasMore);
      setLinksPage(nextPage);
    } catch (error) {
      console.error('Failed to load more links:', error);
    } finally {
      setLoadingMoreLinks(false);
    }
  };

  // File download handler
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

  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="px-4 py-4 space-y-2 border-t border-gray-100">
      <h5 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
        {t('userProfile.sharedMedia')}
      </h5>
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
            {t('directRoomPanel.photosVideos')}
          </span>
          <span className="text-xs text-gray-400">({photosTotal})</span>
        </button>

        {photosExpanded && (
          <div className="mt-2">
            {loadingPhotos ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
              </div>
            ) : photoGroups.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">
                {t('directRoomPanel.noPhotos')}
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
                      t('directRoomPanel.loadMore')
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        )}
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
            {t('directRoomPanel.files')}
          </span>
          <span className="text-xs text-gray-400">({filesTotal})</span>
        </button>

        {filesExpanded && (
          <div className="mt-2">
            {loadingFiles ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
              </div>
            ) : fileGroups.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">
                {t('directRoomPanel.noFiles')}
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
                              <p className="text-xs text-gray-400">{formatFileSize(file.size)}</p>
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
                      t('directRoomPanel.loadMore')
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Links Section */}
      <div>
        <button
          onClick={() => setLinksExpanded(!linksExpanded)}
          className="flex items-center gap-2 w-full text-left py-2 hover:bg-gray-50 rounded-lg transition-colors"
        >
          {linksExpanded ? (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-gray-500" />
          )}
          <Link2 className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">
            {t('directRoomPanel.links')}
          </span>
          <span className="text-xs text-gray-400">({linksTotal})</span>
        </button>

        {linksExpanded && (
          <div className="mt-2">
            {loadingLinks ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
              </div>
            ) : links.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">
                {t('directRoomPanel.noLinks')}
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  {links.map((link, index) => (
                    <a
                      key={`${link.messageId}-${index}`}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-lg transition-colors group"
                    >
                      <div className="w-8 h-8 bg-gray-100 rounded flex items-center justify-center flex-shrink-0">
                        <Link2 className="w-4 h-4 text-gray-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-brand-600 truncate group-hover:underline">
                          {link.url}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                    </a>
                  ))}
                </div>
                {linksHasMore && (
                  <button
                    onClick={handleLoadMoreLinks}
                    disabled={loadingMoreLinks}
                    className="w-full mt-2 py-2 text-sm text-brand-600 hover:bg-brand-50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {loadingMoreLinks ? (
                      <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                    ) : (
                      t('directRoomPanel.loadMore')
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
