export type MediaKind = "photo" | "video";

export type MediaItem = {
  id: string;
  kind: MediaKind;
  src: string;
  thumbSrc?: string;
  filename: string;
  width: number | null;
  height: number | null;
  duration: number | null;
  size: number;
};

export type GalleryGroup = {
  id: string;
  title: string;
  isSingle: boolean;
  coverId: string | null;
  cover: { id: string; kind: MediaKind; src: string; thumbSrc?: string; width: number | null; height: number | null } | null;
  count: number;
  media: MediaItem[];
};
