// Legacy types kept for compatibility with existing components during refactor.
export type PhotoItem = {
  kind: "photo";
  id: string;
  file: string;
  src: string;
  width: number;
  height: number;
};

export type VideoItem = {
  kind: "video";
  id: string;
  file: string;
  src: string;
};

export type GalleryItem = PhotoItem | VideoItem;

export const photos: PhotoItem[] = [];
export const videos: VideoItem[] = [];
