"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import {
  Upload, Trash2, LogOut, ChevronUp, ChevronDown, GripVertical, Image as ImageIcon,
  Film, FolderPlus, Star, ArrowLeft, LoaderCircle,
  Layers, CheckSquare, Square, LayoutGrid, Images, ArrowUpDown, ChevronsUp, ChevronsDown,
} from "lucide-react";
import { INBOX_GROUP_ID } from "@/lib/constants";
import MasonryGrid from "@/components/MasonryGrid";
import usePointerReorder from "@/lib/usePointerReorder";

const GALLERY_VIEW_ID = "__gallery__";

type GalleryCard = {
  key: string;
  id: string | null;
  isSingle: boolean;
  count: number;
  cover: { id: string; kind: "photo" | "video"; src: string; thumbSrc?: string; width?: number | null; height?: number | null } | null;
  mediaIds: string[];
  photos: number;
  videos: number;
};

type Media = {
  id: string;
  group_id: string;
  kind: "photo" | "video";
  object_key: string;
  thumb_key: string | null;
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  duration: number | null;
  sort_order: number;
  created_at: string;
};

type UploadQueueItem = {
  id: string;
  file: File;
  status: "queued" | "preparing" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
};

type Group = {
  id: string;
  title: string;
  cover_media_id: string | null;
  sort_order: number;
  created_at: string;
  count?: number;
  cover?: { id: string; kind: "photo" | "video"; filename: string } | null;
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = init?.body instanceof FormData
    ? { ...(init?.headers || {}) }
    : { "Content-Type": "application/json", ...(init?.headers || {}) };
  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.error || "Ошибка запроса");
  return data as T;
}

function formatBytes(n: number) {
  if (n < 1024) return n + " Б";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " КБ";
  if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " МБ";
  return (n / (1024 * 1024 * 1024)).toFixed(2) + " ГБ";
}

export default function AdminApp({ initialAuthed }: { initialAuthed: boolean }) {
  const [authed, setAuthed] = useState(initialAuthed);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);

  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(GALLERY_VIEW_ID);
  const [media, setMedia] = useState<Media[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selectedIdsRef = useRef<Set<string>>(new Set());
  const [merging, setMerging] = useState(false);
  const [galleryCards, setGalleryCards] = useState<GalleryCard[]>([]);
  const [gallerySelected, setGallerySelected] = useState<Set<string>>(new Set());
  const gallerySelectedRef = useRef<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [thumbsProgress, setThumbsProgress] = useState<string | null>(null);

  const selectedGroup = useMemo(() => groups.find((g) => g.id === selectedGroupId) ?? null, [groups, selectedGroupId]);
  const isInbox = selectedGroupId === INBOX_GROUP_ID;
  const targetAlbums = useMemo(
    () => groups.filter((g) => g.id !== INBOX_GROUP_ID && g.id !== selectedGroupId),
    [groups, selectedGroupId]
  );

  const showNotice = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice((n) => (n?.text === text ? null : n)), 3500);
  };

  const loadGroups = async (keepSelection = true) => {
    const data = await api<{ groups: Group[] }>("/api/admin/groups");
    setGroups(data.groups);
    if (!keepSelection) {
      setSelectedGroupId(GALLERY_VIEW_ID);
      return;
    }
    if (!selectedGroupId || (selectedGroupId !== GALLERY_VIEW_ID && !data.groups.some((g) => g.id === selectedGroupId))) {
      setSelectedGroupId(GALLERY_VIEW_ID);
    }
  };

  const loadGalleryCards = async () => {
    const data = await api<{ cards: GalleryCard[] }>("/api/admin/gallery");
    setGalleryCards(data.cards);
  };

  const loadGroupMedia = async (groupId: string) => {
    if (!groupId || groupId === GALLERY_VIEW_ID) { setMedia([]); return; }
    const data = await api<{ group: Group; media: Media[] }>(`/api/admin/groups/${groupId}`);
    setMedia(data.media);
    setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, ...data.group, count: data.media.length } : g)));
  };

  const updateSelection = useCallback((next: Set<string>) => {
    selectedIdsRef.current = next;
    setSelectedIds(next);
  }, []);

  const clearSelection = useCallback(() => updateSelection(new Set()), [updateSelection]);

  const updateGallerySelection = useCallback((next: Set<string>) => {
    gallerySelectedRef.current = next;
    setGallerySelected(next);
  }, []);

  const clearGallerySelection = useCallback(() => updateGallerySelection(new Set()), [updateGallerySelection]);

  const albumLabel = (id: string) => {
    const idx = groups.filter((g) => g.id !== INBOX_GROUP_ID).findIndex((g) => g.id === id);
    return `Альбом ${idx + 1}`;
  };

  useEffect(() => {
    if (!authed) return;
    Promise.all([loadGroups(false), loadGalleryCards()]).catch((e) => showNotice("err", e.message));
  }, [authed]);

  useEffect(() => {
    if (!authed || !selectedGroupId) { setMedia([]); return; }
    clearSelection();
    loadGroupMedia(selectedGroupId).catch((e) => showNotice("err", e.message));
  }, [authed, selectedGroupId, clearSelection]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLoginError("");
    try {
      await api("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) });
      setAuthed(true);
      setPassword("");
    } catch (err: any) {
      setLoginError(err.message || "Ошибка входа");
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    setAuthed(false);
    setGroups([]);
    setMedia([]);
    setSelectedGroupId(null);
  };

  const createGroup = async () => {
    setBusy("create-group");
    try {
      const data = await api<{ group: Group }>("/api/admin/groups", { method: "POST", body: JSON.stringify({}) });
      await loadGroups();
      setSelectedGroupId(data.group.id);
      showNotice("ok", "Альбом создан");
    } catch (e: any) {
      showNotice("err", e.message);
    } finally {
      setBusy(null);
    }
  };

  const deleteGroup = async (group: Group) => {
    if (!window.confirm("Удалить этот альбом и все его файлы? Это нельзя отменить.")) return;
    setBusy("delete-group");
    try {
      await api(`/api/admin/groups/${group.id}`, { method: "DELETE" });
      const next = groups.filter((g) => g.id !== group.id);
      setGroups(next);
      if (selectedGroupId === group.id) { setSelectedGroupId(GALLERY_VIEW_ID); setMedia([]); }
      await loadGalleryCards();
      showNotice("ok", "Альбом удалён");
    } catch (e: any) {
      showNotice("err", e.message);
    } finally {
      setBusy(null);
    }
  };

  const saveGroupOrder = async (reordered: Group[]) => {
    const prevGroups = groups;
    const prevCards = galleryCards;
    setGroups(reordered);
    const albumIds = reordered.filter((g) => g.id !== INBOX_GROUP_ID).map((g) => g.id);
    let ai = 0;
    const nextCards = galleryCards.map((c) => {
      if (c.isSingle) return c;
      const id = albumIds[ai++] ?? c.id ?? "";
      return { ...c, key: `group:${id}`, id };
    });
    setGalleryCards(nextCards);
    try {
      await api("/api/admin/groups", { method: "PATCH", body: JSON.stringify({ order: reordered.map((g) => g.id) }) });
      await api("/api/admin/gallery/order", { method: "PATCH", body: JSON.stringify({ order: nextCards.map((c) => c.key) }) });
    } catch (e: any) {
      setGroups(prevGroups);
      setGalleryCards(prevCards);
      showNotice("err", e.message || "Не удалось сохранить порядок альбомов");
    }
  };

  const saveGalleryOrder = async (reordered: GalleryCard[]) => {
    const prev = galleryCards;
    setGalleryCards(reordered);
    const albumOrder = reordered.filter((c) => !c.isSingle).map((c) => c.id).filter((id): id is string => !!id);
    const nextGroups = [...groups].sort((a, b) => {
      if (a.id === INBOX_GROUP_ID) return -1;
      if (b.id === INBOX_GROUP_ID) return 1;
      return albumOrder.indexOf(a.id) - albumOrder.indexOf(b.id);
    });
    setGroups(nextGroups);
    try {
      await api("/api/admin/gallery/order", { method: "PATCH", body: JSON.stringify({ order: reordered.map((c) => c.key) }) });
      if (albumOrder.length > 0) {
        await api("/api/admin/groups", { method: "PATCH", body: JSON.stringify({ order: nextGroups.map((g) => g.id) }) });
      }
      return true;
    } catch (e: any) {
      setGalleryCards(prev);
      setGroups(groups);
      showNotice("err", e.message || "Не удалось сохранить порядок галереи");
      return false;
    }
  };

  const reverseGalleryOrder = async () => {
    if (galleryCards.length < 2 || deleting) return;
    const reversed = [...galleryCards].reverse();
    const ok = await saveGalleryOrder(reversed);
    if (ok) showNotice("ok", "Порядок отзеркален");
  };

  const toggleGallerySelect = useCallback((key: string) => {
    const next = new Set(gallerySelectedRef.current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    updateGallerySelection(next);
  }, [updateGallerySelection]);

  const galleryDnd = usePointerReorder({
    kind: "gallery",
    onDrop: async (sourceKey, targetKey, after) => {
      const source = galleryCards.find((c) => c.key === sourceKey);
      if (!source) return;
      const rest = galleryCards.filter((c) => c.key !== sourceKey);
      const targetIdx = rest.findIndex((c) => c.key === targetKey);
      if (targetIdx < 0) return;
      rest.splice(targetIdx + (after ? 1 : 0), 0, source);
      if (await saveGalleryOrder(rest)) showNotice("ok", "Порядок галереи сохранён");
    },
  });

  const moveGalleryCardToEdge = async (key: string, edge: "start" | "end") => {
    const source = galleryCards.find((c) => c.key === key);
    if (!source) return;
    const rest = galleryCards.filter((c) => c.key !== key);
    const next = edge === "start" ? [source, ...rest] : [...rest, source];
    if (await saveGalleryOrder(next)) showNotice("ok", edge === "start" ? "Карточка перемещена в начало" : "Карточка перемещена в конец");
  };

  const bulkDeleteMedia = async (ids: string[]) => {
    if (ids.length === 0 || deleting) return;
    if (!window.confirm(`Удалить выбранные файлы (${ids.length})? Это нельзя отменить.`)) return;
    setDeleting(true);
    try {
      const data = await api<{ count: number }>("/api/admin/media/bulk", { method: "DELETE", body: JSON.stringify({ ids }) });
      clearSelection();
      await Promise.all([loadGroupMedia(selectedGroupId ?? ""), loadGroups(true), loadGalleryCards()]);
      showNotice("ok", `Удалено: ${data.count}`);
    } catch (e: any) {
      showNotice("err", e.message || "Не удалось удалить файлы");
    } finally {
      setDeleting(false);
    }
  };

  const bulkDeleteGallery = async () => {
    const keys = Array.from(gallerySelectedRef.current);
    if (keys.length === 0 || deleting) return;
    const cards = galleryCards.filter((c) => keys.includes(c.key));
    const ids = Array.from(new Set(cards.flatMap((c) => c.mediaIds)));
    const albumCount = cards.filter((c) => !c.isSingle).length;
    const label = albumCount > 0
      ? `Удалить выбранные карточки (${cards.length}: ${albumCount} альбомов, ${ids.length} файлов)? Это нельзя отменить.`
      : `Удалить выбранные фото (${ids.length})? Это нельзя отменить.`;
    if (!window.confirm(label)) return;
    setDeleting(true);
    try {
      const albumIds = cards.filter((c) => !c.isSingle).map((c) => c.id).filter((id): id is string => !!id);
      for (const id of albumIds) {
        await api(`/api/admin/groups/${id}`, { method: "DELETE" });
      }
      const singleIds = cards.filter((c) => c.isSingle).flatMap((c) => c.mediaIds);
      if (singleIds.length > 0) {
        await api("/api/admin/media/bulk", { method: "DELETE", body: JSON.stringify({ ids: singleIds }) });
      }
      clearGallerySelection();
      await Promise.all([loadGroups(true), loadGalleryCards()]);
      showNotice("ok", `Удалено: ${albumIds.length} альбомов и ${singleIds.length} отдельных фото`);
    } catch (e: any) {
      showNotice("err", e.message || "Не удалось удалить выбранное");
    } finally {
      setDeleting(false);
    }
  };

  const moveGroup = async (groupId: string, dir: -1 | 1) => {
    const idx = groups.findIndex((g) => g.id === groupId);
    const nextIdx = idx + dir;
    const inboxIdx = groups.findIndex((g) => g.id === INBOX_GROUP_ID);
    if (idx < 0 || nextIdx < 0 || nextIdx >= groups.length) return;
    if (inboxIdx >= 0 && (idx === inboxIdx || nextIdx === inboxIdx)) return;
    const reordered = [...groups];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(nextIdx, 0, item);
    await saveGroupOrder(reordered);
  };

  const groupDnd = usePointerReorder({
    kind: "group",
    axis: "y",
    onDrop: async (sourceId, targetId, after) => {
      if (sourceId === INBOX_GROUP_ID || targetId === INBOX_GROUP_ID) return;
      const source = groups.find((g) => g.id === sourceId);
      if (!source) return;
      const rest = groups.filter((g) => g.id !== sourceId);
      const targetIdx = rest.findIndex((g) => g.id === targetId);
      if (targetIdx < 0) return;
      rest.splice(targetIdx + (after ? 1 : 0), 0, source);
      await saveGroupOrder(rest);
      showNotice("ok", "Порядок альбомов сохранён");
    },
  });

  const saveMediaOrder = async (reordered: Media[]) => {
    if (!selectedGroupId || reordered.length === 0) return;
    const prev = media;
    setMedia(reordered);
    try {
      await api(`/api/admin/media/${reordered[0].id}`, {
        method: "PATCH",
        body: JSON.stringify({ groupId: selectedGroupId, order: reordered.map((m) => m.id) }),
      });
    } catch (e: any) {
      setMedia(prev);
      showNotice("err", e.message || "Не удалось сохранить порядок");
    }
  };

  const setCover = async (mediaId: string) => {
    if (!selectedGroupId) return;
    try {
      await api(`/api/admin/groups/${selectedGroupId}`, { method: "PATCH", body: JSON.stringify({ cover_media_id: mediaId }) });
      await loadGroups();
      showNotice("ok", "Обложка альбома обновлена");
    } catch (e: any) {
      showNotice("err", e.message);
    }
  };

  const uploadFormWithProgress = (form: FormData, onProgress: (pct: number) => void): Promise<{ created: any[]; errors: any[] }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/admin/upload");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) resolve(data);
          else reject(new Error((data as any)?.error || "Ошибка загрузки"));
        } catch {
          reject(new Error("Ошибка загрузки"));
        }
      };
      xhr.onerror = () => reject(new Error("Ошибка сети при загрузке"));
      xhr.send(form);
    });
  };

  const uploadFiles = async () => {
    if (selectedFiles.length === 0) {
      showNotice("err", "Сначала выберите фото или видео");
      return;
    }
    const queue: UploadQueueItem[] = selectedFiles.map((file, i) => ({
      id: `${Date.now()}-${i}-${file.name}`,
      file,
      status: "queued",
      progress: 0,
    }));
    setUploadQueue(queue);
    setBusy("upload");
    let ok = 0;
    let failed = 0;
    try {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        setUploadQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, status: "preparing", progress: 0, error: undefined } : q));
        try {
          const form = await buildUploadForm([item.file]);
          setUploadQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, status: "uploading", progress: 0 } : q));
          const data = await uploadFormWithProgress(form, (pct) => {
            setUploadQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, progress: pct } : q));
          });
          const createdCount = data.created?.length || 0;
          const batchFailed = data.errors?.length || 0;
          ok += createdCount;
          failed += batchFailed;
          if (batchFailed > 0 && createdCount === 0) {
            const msg = (data.errors?.[0] as any)?.error || "Ошибка обработки файла";
            setUploadQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, status: "error", progress: 100, error: msg } : q));
          } else {
            setUploadQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, status: "done", progress: 100 } : q));
          }
        } catch (e: any) {
          failed += 1;
          setUploadQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, status: "error", error: e?.message || "Ошибка загрузки" } : q));
        }
      }
      setSelectedFiles([]);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
      await loadGroups(true);
      setSelectedGroupId(INBOX_GROUP_ID);
      await Promise.all([loadGroupMedia(INBOX_GROUP_ID), loadGalleryCards()]);
      if (ok > 0) showNotice("ok", `Загружено: ${ok}${failed ? `, ошибок: ${failed}` : ""}`);
      else showNotice("err", "Не удалось загрузить файлы");
    } catch (e: any) {
      showNotice("err", e.message || "Ошибка загрузки");
    } finally {
      setBusy(null);
    }
  };

  const buildMissingThumbs = async () => {
    if (thumbsProgress) return;
    setThumbsProgress("поиск...");
    try {
      const data = await api<{ groups: (Group & { media: Media[] })[] }>("/api/admin/groups");
      const missing = data.groups.flatMap((g) => g.media).filter((m) => !m.thumb_key);
      if (missing.length === 0) {
        showNotice("ok", "Миниатюры готовы для всех файлов");
        return;
      }
      let done = 0;
      let failed = 0;
      for (const item of missing) {
        setThumbsProgress(`${done + failed + 1} / ${missing.length}`);
        try {
          const res = await fetch(`/api/media/file/${item.id}`);
          if (!res.ok) { failed++; continue; }
          const blob = await res.blob();
          const file = new File([blob], item.filename, { type: item.mime || blob.type || "application/octet-stream" });
          const meta = await readMediaMetaAndThumb(file, item.kind);
          if (!meta.thumb) { failed++; continue; }
          const form = new FormData();
          form.append("thumb", meta.thumb, "thumb.jpg");
          await api(`/api/admin/media/${item.id}/thumb`, { method: "PATCH", body: form });
          done++;
        } catch { failed++; }
      }
      await loadGroups(true);
      if (selectedGroupId) await loadGroupMedia(selectedGroupId);
      showNotice("ok", `Миниатюры созданы: ${done}${failed ? `, пропущено: ${failed}` : ""}`);
    } catch (e: any) {
      showNotice("err", e.message || "Не удалось создать миниатюры");
    } finally {
      setThumbsProgress(null);
    }
  };

  const toggleSelect = useCallback((id: string) => {
    const next = new Set(selectedIdsRef.current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateSelection(next);
  }, [updateSelection]);

  const mergeSelected = async (targetGroupId: string | null) => {
    const ids = Array.from(selectedIdsRef.current);
    if (ids.length === 0) return;
    setMerging(true);
    try {
      const data = await api<{ group: Group; count: number; added: number }>("/api/admin/groups/merge", {
        method: "POST",
        body: JSON.stringify({ ids, targetGroupId }),
      });
      clearSelection();
      await loadGroups(true);
      setSelectedGroupId(data.group.id);
      await Promise.all([loadGroupMedia(data.group.id), loadGalleryCards()]);
      showNotice("ok", `Добавлено в альбом: ${data.added}`);
    } catch (e: any) {
      showNotice("err", e.message || "Не удалось добавить в альбом");
    } finally {
      setMerging(false);
    }
  };

  const deleteMedia = async (item: Media) => {
    if (!window.confirm(`Удалить файл «${item.filename}»?`)) return;
    try {
      await api(`/api/admin/media/${item.id}`, { method: "DELETE" });
      setMedia((prev) => prev.filter((m) => m.id !== item.id));
      await loadGroups();
    } catch (e: any) {
      showNotice("err", e.message);
    }
  };

  if (!authed) {
    return (
      <div className="min-h-screen bg-[#F6F3EE] pb-24 text-[#2B2520]">
        <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
          <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.32em] text-[#7A7168]">Админка</p>
          <h1 className="mt-4 font-serif text-5xl font-medium tracking-tight text-[#2B2520]">Вход</h1>
          <p className="mt-4 font-sans text-[15px] leading-7 text-[#6F665D]">
            Введите пароль администратора, чтобы загружать и организовывать фото и видео.
          </p>
          <form onSubmit={login} className="mt-10 space-y-4">
            <label className="block">
              <span className="mb-2 block font-sans text-[12px] font-semibold uppercase tracking-[0.16em] text-[#6F665D]">Пароль</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-[#D8D1C7] bg-white px-4 py-3 font-sans text-[15px] text-[#2B2520] outline-none transition-colors focus:border-[#8C7A5B]"
                placeholder="Введите пароль"
                autoFocus
              />
            </label>
            {loginError && <p className="font-sans text-[14px] text-[#A14A3B]">{loginError}</p>}
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center bg-[#2B2520] px-6 py-4 font-sans text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F6F3EE] transition-colors hover:bg-[#3A332C] disabled:opacity-60"
            >
              {loading ? "Входим..." : "Войти"}
            </button>
          </form>
          <p className="mt-6 font-sans text-[12px] leading-6 text-[#8A8075]">
            Пароль задаётся в <code className="bg-[#EFEAE2] px-1.5 py-0.5">.env</code> (переменная <code className="bg-[#EFEAE2] px-1.5 py-0.5">ADMIN_PASSWORD</code>).
          </p>
          <a href="/" className="mt-8 self-start font-sans text-[13px] text-[#6F665D] underline decoration-[#D8D1C7] underline-offset-4 hover:text-[#2B2520]">
            ← На сайт
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F3EE] text-[#2B2520]">
      <header className="sticky top-0 z-30 border-b border-[#DDD5C9] bg-[#F6F3EE]/92 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">
            <a href="/" className="inline-flex items-center gap-2 font-sans text-[12px] font-semibold uppercase tracking-[0.16em] text-[#6F665D] hover:text-[#2B2520]">
              <ArrowLeft className="h-4 w-4" /> Сайт
            </a>
            <div className="hidden h-4 w-px bg-[#D8D1C7] sm:block" />
            <div>
              <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.28em] text-[#8A8075]">Свадебная галерея</p>
              <h1 className="font-serif text-2xl font-medium tracking-tight text-[#2B2520]">Админка</h1>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <button
              onClick={buildMissingThumbs}
              disabled={!!thumbsProgress}
              title="Создать лёгкие миниатюры для уже загруженных фото и видео, чтобы галерея открывалась быстрее"
              className="inline-flex items-center gap-2 border border-[#DDD5C9] px-3 py-2 font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6F665D] hover:border-[#2B2520] hover:text-[#2B2520] disabled:opacity-60"
            >
              {thumbsProgress ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
              {thumbsProgress ? `Миниатюры: ${thumbsProgress}` : "Оптимизировать фото"}
            </button>
            <button onClick={logout} className="inline-flex items-center gap-2 font-sans text-[12px] font-semibold uppercase tracking-[0.14em] text-[#6F665D] hover:text-[#2B2520]">
              <LogOut className="h-4 w-4" /> Выйти
            </button>
          </div>
        </div>
      </header>

      <section className="border-b border-[#DDD5C9] bg-[#FBF8F3]">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8A8075]">Шаг 1 · Загрузка</p>
              <h2 className="mt-2 font-serif text-2xl font-medium tracking-tight text-[#2B2520]">Фото и видео без альбома</h2>
              <p className="mt-2 max-w-2xl font-sans text-[13px] leading-6 text-[#7A7168]">
                Загружайте подряд всё, что хотите показать гостям. Файлы попадут в «Новые загрузки».
                Потом отметьте похожие снимки галочками и объедините их в альбом — на сайте останется
                одна карточка с плашкой «N фото». Видео загружается здесь же.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center">
              <input
                ref={uploadInputRef}
                type="file"
                multiple
                accept="image/*,video/*"
                className="w-full max-w-xs font-sans text-[12px] text-[#6F665D] file:mr-3 file:border-0 file:bg-[#E8E1D6] file:px-4 file:py-3 file:font-sans file:text-[11px] file:font-semibold file:uppercase file:tracking-[0.14em] file:text-[#2B2520]"
                onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
              />
              <button
                onClick={uploadFiles}
                disabled={busy === "upload" || selectedFiles.length === 0}
                className="inline-flex items-center justify-center gap-2 bg-[#2B2520] px-5 py-3 font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F6F3EE] hover:bg-[#3A332C] disabled:opacity-50"
              >
                {busy === "upload" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Загрузить фото и видео
              </button>
            </div>
          </div>
          {selectedFiles.length > 0 && busy !== "upload" && (
            <p className="mt-3 font-sans text-[12px] text-[#6F665D]">
              Выбрано файлов: {selectedFiles.length}. Можно смешивать фото и видео в одной загрузке.
            </p>
          )}
          {uploadQueue.length > 0 && (
            <div className="mt-4 border border-[#DDD5C9] bg-[#F6F3EE]">
              <div className="flex items-center justify-between gap-3 border-b border-[#DDD5C9] px-4 py-3">
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6F665D]">
                  Очередь загрузки
                </p>
                <p className="font-sans text-[12px] text-[#6F665D]">
                  {uploadQueue.filter((q) => q.status === "done").length} / {uploadQueue.length}
                </p>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {uploadQueue.map((item) => {
                  const pct = item.status === "done" ? 100 : item.status === "preparing" ? 0 : item.progress;
                  const statusLabel =
                    item.status === "queued" ? "В очереди" :
                    item.status === "preparing" ? "Подготовка..." :
                    item.status === "uploading" ? `Загрузка ${pct}%` :
                    item.status === "done" ? "Готово" :
                    item.error || "Ошибка";
                  const barColor = item.status === "error" ? "bg-[#A14A3B]" : item.status === "done" ? "bg-[#2F6A4F]" : "bg-[#8C7A5B]";
                  return (
                    <div key={item.id} className="border-b border-[#E6DED2] px-4 py-3 last:border-b-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-sans text-[13px] text-[#2B2520]">{item.file.name}</p>
                          <p className="mt-1 font-sans text-[11px] text-[#7A7168]">{formatBytes(item.file.size)}</p>
                        </div>
                        <p className={`shrink-0 font-sans text-[11px] ${item.status === "error" ? "text-[#A14A3B]" : item.status === "done" ? "text-[#2F6A4F]" : "text-[#6F665D]"}`}>
                          {statusLabel}
                        </p>
                      </div>
                      <div className="mt-2 h-1.5 w-full bg-[#E8E1D6]">
                        <div className={`h-full transition-[width] duration-200 ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {notice && (
        <div className={`fixed right-4 top-20 z-50 px-4 py-3 font-sans text-[13px] shadow-lg ${notice.type === "ok" ? "bg-[#2F6A4F] text-white" : "bg-[#A14A3B] text-white"}`}>
          {notice.text}
        </div>
      )}

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="self-start border border-[#DDD5C9] bg-[#FBF8F3]">
          <div className="flex items-center justify-between gap-3 border-b border-[#DDD5C9] px-5 py-4">
            <div>
              <h2 className="font-sans text-[12px] font-semibold uppercase tracking-[0.2em] text-[#2B2520]">Альбомы</h2>
              <p className="mt-1 font-sans text-[12px] text-[#7A7168]">порядок карточек на сайте</p>
            </div>
            <button
              onClick={createGroup}
              disabled={busy === "create-group"}
              className="inline-flex items-center gap-2 bg-[#2B2520] px-3 py-2 font-sans text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F6F3EE] hover:bg-[#3A332C] disabled:opacity-60"
            >
              <FolderPlus className="h-3.5 w-3.5" /> Новый
            </button>
          </div>
          <div className="max-h-[70vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedGroupId(GALLERY_VIEW_ID)}
              className={`flex w-full items-center gap-3 border-b border-[#E6DED2] px-4 py-4 text-left ${selectedGroupId === GALLERY_VIEW_ID ? "bg-[#F0EAE1]" : "hover:bg-[#F7F3ED]"}`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#E8E1D6] text-[#7A7168]">
                <LayoutGrid className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-sans text-[14px] font-medium text-[#2B2520]">Вся галерея</span>
                <span className="mt-1 block font-sans text-[12px] text-[#7A7168]">{galleryCards.length} карточек · порядок на сайте</span>
              </span>
            </button>
            {groups.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="font-serif text-2xl text-[#5A534B]">Пока пусто</p>
                <p className="mt-3 font-sans text-[13px] leading-6 text-[#7A7168]">Загрузите первые фото — они появятся в галерее.</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E6DED2]">
                {groups.map((g, idx) => (
                  <li
                    key={g.id}
                    {...(g.id !== INBOX_GROUP_ID ? groupDnd.dragProps(g.id) : {})}
                    className={`${selectedGroupId === g.id ? "bg-[#F0EAE1]" : "bg-transparent hover:bg-[#F7F3ED]"} ${groupDnd.activeKey === g.id ? "cursor-grabbing select-none opacity-50" : ""} ${groupDnd.overKey === g.id ? "border-t-2 border-[#8C7A5B]" : ""}`}
                  >
                    <button type="button" onClick={() => setSelectedGroupId(g.id)} className="flex w-full items-start gap-3 px-4 py-4 text-left">
                      {g.id !== INBOX_GROUP_ID && <GripVertical className="mt-1 h-4 w-4 shrink-0 cursor-grab text-[#A79D90]" />}
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center bg-[#E8E1D6] text-[#7A7168]">
                        {g.cover?.kind === "video" ? <Film className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-sans text-[14px] font-medium text-[#2B2520]">
                          {g.id === INBOX_GROUP_ID ? "Новые загрузки" : albumLabel(g.id)}
                        </p>
                        <p className="mt-1 font-sans text-[12px] text-[#7A7168]">{g.count ?? 0} файлов</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 px-4 pb-3">
                      <button onClick={() => moveGroup(g.id, -1)} disabled={idx === 0 || g.id === INBOX_GROUP_ID} className="p-1.5 text-[#7A7168] hover:text-[#2B2520] disabled:opacity-30" title="Выше"><ChevronUp className="h-4 w-4" /></button>
                      <button onClick={() => moveGroup(g.id, 1)} disabled={idx === groups.length - 1 || g.id === INBOX_GROUP_ID} className="p-1.5 text-[#7A7168] hover:text-[#2B2520] disabled:opacity-30" title="Ниже"><ChevronDown className="h-4 w-4" /></button>
                      <button onClick={() => deleteGroup(g)} disabled={g.id === INBOX_GROUP_ID} className="ml-auto p-1.5 text-[#A14A3B]/70 hover:text-[#A14A3B] disabled:opacity-30" title="Удалить"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <main className="min-w-0 border border-[#DDD5C9] bg-[#FBF8F3]">
          {selectedIds.size > 0 && selectedGroup && (
          <section className="sticky top-0 z-20 border-b border-[#DDD5C9] bg-[#F7F3ED] px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.18em] text-[#2B2520]">
                Выбрано: {selectedIds.size}
              </p>
              <span className="font-sans text-[12px] text-[#7A7168]">Добавить в:</span>
              {targetAlbums.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => mergeSelected(g.id)}
                  disabled={merging || busy === "upload"}
                  className="border border-[#C9BCA8] bg-white px-3 py-2 font-sans text-[12px] font-medium text-[#2B2520] transition-colors hover:border-[#8C7A5B] hover:bg-[#F0EAE1] disabled:opacity-50"
                >
                  {albumLabel(g.id)} · {g.count ?? 0}
                </button>
              ))}
              <button
                type="button"
                onClick={() => mergeSelected(null)}
                disabled={merging || busy === "upload"}
                className="inline-flex items-center gap-2 bg-[#2B2520] px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6F3EE] hover:bg-[#3A332C] disabled:opacity-50"
              >
                {merging ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
                Создать альбом из выбранных
              </button>
              <button
                type="button"
                onClick={() => bulkDeleteMedia(Array.from(selectedIdsRef.current))}
                disabled={deleting || merging}
                className="inline-flex items-center gap-2 border border-[#A14A3B] px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A14A3B] hover:bg-[#A14A3B] hover:text-white disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                Удалить выбранные ({selectedIds.size})
              </button>
              <button
                type="button"
                onClick={clearSelection}
                disabled={merging}
                className="ml-auto font-sans text-[12px] text-[#7A7168] underline underline-offset-4 hover:text-[#2B2520] disabled:opacity-50"
              >
                Снять выбор
              </button>
            </div>
          </section>
        )}

          {selectedGroupId === GALLERY_VIEW_ID ? (
            <GalleryEditor
              cards={galleryCards}
              selected={gallerySelected}
              dragKey={galleryDnd.activeKey}
              overKey={galleryDnd.overKey}
              deleting={deleting}
              onToggleSelect={toggleGallerySelect}
              onClearSelection={clearGallerySelection}
              onBulkDelete={bulkDeleteGallery}
              onReverse={reverseGalleryOrder}
              onOpenAlbum={(id) => setSelectedGroupId(id)}
              dragProps={galleryDnd.dragProps}
              onMoveToEdge={moveGalleryCardToEdge}
            />
          ) : !selectedGroup ? (
            <div className="flex min-h-[420px] items-center justify-center px-6 py-16 text-center">
              <div>
                <p className="font-serif text-3xl text-[#5A534B]">Выберите альбом</p>
                <p className="mt-3 font-sans text-[14px] leading-7 text-[#7A7168]">Или создайте новый — туда можно загрузить фото и видео.</p>
              </div>
            </div>
          ) : (
            <GroupEditor
              key={selectedGroup.id}
              group={selectedGroup}
              media={media}
              onChanged={async () => { await Promise.all([loadGroupMedia(selectedGroup.id), loadGroups(true), loadGalleryCards()]); }}
              onReorderMedia={saveMediaOrder}
              onDeleteMedia={deleteMedia}
              onSetCover={setCover}
              showNotice={showNotice}
              isInbox={isInbox}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
            />
          )}
        </main>
      </div>

      {(selectedIds.size > 0 || gallerySelected.size > 0) && (
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#DDD5C9] bg-[#FBF8F3] px-4 py-3 shadow-[0_-6px_24px_rgba(43,37,32,0.08)] sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
            {selectedIds.size > 0 ? (
              <>
                <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.16em] text-[#2B2520]">
                  Выбрано: {selectedIds.size}
                </span>
                <button
                  type="button"
                  onClick={() => mergeSelected(null)}
                  disabled={merging || busy === "upload"}
                  className="inline-flex items-center gap-2 bg-[#2B2520] px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F6F3EE] hover:bg-[#3A332C] disabled:opacity-50"
                >
                  <Layers className="h-4 w-4" />
                  Создать альбом из выбранных
                </button>
                <button
                  type="button"
                  onClick={() => bulkDeleteMedia(Array.from(selectedIdsRef.current))}
                  disabled={deleting || merging}
                  className="inline-flex items-center gap-2 border border-[#A14A3B] px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A14A3B] hover:bg-[#A14A3B] hover:text-white disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Удалить выбранные ({selectedIds.size})
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  disabled={merging}
                  className="ml-auto font-sans text-[12px] text-[#7A7168] underline underline-offset-4 hover:text-[#2B2520] disabled:opacity-50"
                >
                  Снять выбор
                </button>
              </>
            ) : (
              <>
                <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.16em] text-[#2B2520]">
                  Выбрано карточек: {gallerySelected.size}
                </span>
                <button
                  type="button"
                  onClick={bulkDeleteGallery}
                  disabled={deleting}
                  className="inline-flex items-center gap-2 border border-[#A14A3B] px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A14A3B] hover:bg-[#A14A3B] hover:text-white disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Удалить выбранные ({gallerySelected.size})
                </button>
                <button
                  type="button"
                  onClick={clearGallerySelection}
                  disabled={deleting}
                  className="ml-auto font-sans text-[12px] text-[#7A7168] underline underline-offset-4 hover:text-[#2B2520] disabled:opacity-50"
                >
                  Снять выбор
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function GroupEditor({
  group,
  media,
  onChanged,
  onReorderMedia,
  onDeleteMedia,
  onSetCover,
  showNotice,
  isInbox,
  selectedIds,
  onToggleSelect,
}: {
  group: Group;
  media: Media[];
  onChanged: () => Promise<void>;
  onReorderMedia: (ordered: Media[]) => Promise<void>;
  onDeleteMedia: (item: Media) => Promise<void>;
  onSetCover: (id: string) => Promise<void>;
  showNotice: (type: "ok" | "err", text: string) => void;
  isInbox: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");
  const [dragOver, setDragOver] = useState(false);
  const mediaDnd = usePointerReorder({
    kind: "media",
    onDrop: async (sourceId, targetId, after) => {
      const source = media.find((m) => m.id === sourceId);
      if (!source) return;
      const rest = media.filter((m) => m.id !== sourceId);
      const targetIdx = rest.findIndex((m) => m.id === targetId);
      if (targetIdx < 0) return;
      rest.splice(targetIdx + (after ? 1 : 0), 0, source);
      await onReorderMedia(rest);
      showNotice("ok", "Порядок сохранён");
    },
  });

  const uploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploading(true);
    setUploadProgress(`0 / ${list.length}`);
    let ok = 0;
    let failed = 0;

    // upload in small batches to avoid huge request bodies
    const batchSize = 10;
    for (let i = 0; i < list.length; i += batchSize) {
      const batch = list.slice(i, i + batchSize);
      const form = await buildUploadForm(batch, group.id);
      try {
        const res = await fetch("/api/admin/upload", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((data as any)?.error || "Ошибка загрузки");
        const created = Array.isArray((data as any).created) ? (data as any).created : [];
        const errors = Array.isArray((data as any).errors) ? (data as any).errors : [];
        ok += created.length;
        failed += errors.length;
      } catch (e: any) {
        failed += batch.length;
        showNotice("err", e.message || "Ошибка загрузки");
      }
      setUploadProgress(`${Math.min(i + batch.length, list.length)} / ${list.length}`);
    }

    setUploading(false);
    setUploadProgress("");
    await onChanged();
    if (ok > 0) showNotice("ok", `Загружено: ${ok}${failed ? `, ошибок: ${failed}` : ""}`);
    else if (failed > 0) showNotice("err", "Не удалось загрузить файлы");
  };

  const onInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) await uploadFiles(files);
    e.target.value = "";
  };

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) await uploadFiles(e.dataTransfer.files);
  };

  return (
    <div>
      <div className="flex flex-col gap-4 border-b border-[#DDD5C9] px-5 py-5 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div>
          <h2 className="font-serif text-4xl font-medium tracking-tight text-[#2B2520]">
            {group.id === INBOX_GROUP_ID ? "Новые загрузки" : "Альбом"}
          </h2>
          <p className="mt-2 font-sans text-[13px] text-[#7A7168]">
            {media.length} {plural(media.length, "файл", "файла", "файлов")}
          </p>
        </div>
        {!isInbox && (
          <div className="flex items-center gap-3">
            <input ref={inputRef} type="file" multiple accept="image/*,video/*" className="hidden" onChange={onInputChange} />
            <button
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 bg-[#2B2520] px-5 py-3 font-sans text-[11px] font-semibold uppercase tracking-[0.18em] text-[#F6F3EE] hover:bg-[#3A332C] disabled:opacity-60"
            >
              {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading ? `Загрузка ${uploadProgress}` : "Добавить в альбом"}
            </button>
          </div>
        )}
      </div>

      {!isInbox && (
        <div
          onDragEnter={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={(e) => { e.preventDefault(); setDragOver(false); }}
          onDrop={onDrop}
          className={`m-5 border border-dashed px-5 py-6 text-center font-sans text-[13px] transition-colors sm:m-6 ${dragOver ? "border-[#8C7A5B] bg-[#F0EAE1] text-[#2B2520]" : "border-[#D8D1C7] bg-[#F7F3ED] text-[#7A7168]"}`}
        >
          Перетащите фото и видео сюда или нажмите «Добавить в альбом». Можно выбрать сразу много файлов.
        </div>
      )}

      {media.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="font-serif text-3xl text-[#5A534B]">В альбоме пока пусто</p>
          <p className="mt-3 font-sans text-[14px] leading-7 text-[#7A7168]">
            {isInbox
              ? "Загрузите фото и видео в блоке сверху, затем отметьте галочками нужные и добавьте их в альбом."
              : "Загрузите фото и видео — они появятся на сайте в этом альбоме."}
          </p>
        </div>
      ) : (
        <div>
          {media.length > 1 && (
            <p className="px-5 pt-4 font-sans text-[12px] text-[#8A8075] sm:px-6">
              Перетащите карточку за любое место, чтобы изменить порядок.
            </p>
          )}
          <div className="grid grid-cols-2 gap-4 p-5 sm:p-6 md:grid-cols-3 xl:grid-cols-4">
          {media.length > 0 ? media.map((item, idx) => {
            const isCover = group.cover_media_id === item.id || (!group.cover_media_id && idx === 0);
            return (
              <div
                key={item.id}
                {...mediaDnd.dragProps(item.id)}
                className={
                  "group cursor-grab select-none border bg-white active:cursor-grabbing " +
                  (mediaDnd.activeKey === item.id ? "opacity-50 border-[#DDD5C9] " : "border-[#DDD5C9] ") +
                  (mediaDnd.overKey === item.id ? "ring-2 ring-[#8C7A5B]" : selectedIds.has(item.id) ? "ring-2 ring-[#8C7A5B]" : "")
                }
              >
                <div className="relative aspect-[4/5] overflow-hidden bg-[#E8E1D6]">
                  {item.kind === "photo" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/media/file/${item.id}?thumb=1`} alt={item.filename} draggable={false} className="h-full w-full object-cover" />
                  ) : (
                    <div className="relative flex h-full w-full items-center justify-center bg-[#2B2520] text-[#F6F3EE]">
                      <video src={`/api/media/file/${item.id}#t=0.1`} draggable={false} className="absolute inset-0 h-full w-full object-cover opacity-70" muted playsInline preload="metadata" />
                      <Film className="relative h-8 w-8" />
                    </div>
                  )}
                  <button
                    type="button"
                    draggable={false}
                    onClick={(e) => { e.stopPropagation(); onToggleSelect(item.id); }}
                    className="absolute left-2 top-2 z-10 bg-white/90 p-1.5 text-[#2B2520] shadow-sm"
                    title={selectedIds.has(item.id) ? "Снять выбор" : "Выбрать для альбома"}
                  >
                    {selectedIds.has(item.id) ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                  </button>
                  <div className="absolute right-2 top-2 flex gap-2">
                    <span className="bg-black/45 px-2 py-1 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-sm">
                      {item.kind === "photo" ? "Фото" : "Видео"}
                    </span>
                    {isCover && (
                      <span className="bg-[#B89B5E]/90 px-2 py-1 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
                        Обложка
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-3">
                  <p className="truncate font-sans text-[12px] text-[#4F4740]" title={item.filename}>{item.filename}</p>
                  <p className="mt-1 font-sans text-[11px] text-[#8A8075]">{formatBytes(item.size)}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1">
                    <span className="inline-flex p-1.5 text-[#8A8075]" title="Перетащите, чтобы изменить порядок"><GripVertical className="h-4 w-4" /></span>
                    <button onClick={() => onSetCover(item.id)} className={`p-1.5 ${isCover ? "text-[#B89B5E]" : "text-[#7A7168] hover:text-[#2B2520]"}`} title="Сделать обложкой"><Star className="h-4 w-4" /></button>
                    <button onClick={() => onDeleteMedia(item)} className="ml-auto p-1.5 text-[#A14A3B]/70 hover:text-[#A14A3B]" title="Удалить"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            );
          }) : null}
          </div>
        </div>
      )}
    </div>
  );
}

type MediaMetaResult = {
  width?: number;
  height?: number;
  duration?: number;
  thumb?: Blob;
};

function mediaKind(file: File): "photo" | "video" {
  const m = (file.type || "").toLowerCase();
  if (m.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name)) return "video";
  return "photo";
}

async function buildUploadForm(files: File[], groupId?: string): Promise<FormData> {
  const metas = await Promise.all(files.map((f) => readMediaMetaAndThumb(f, mediaKind(f))));
  const form = new FormData();
  if (groupId) form.append("groupId", groupId);
  files.forEach((f, idx) => {
    form.append("files", f);
    const meta = metas[idx];
    const thumb = meta?.thumb;
    if (thumb) form.append(`thumb_${idx}`, thumb, `thumb-${idx}.jpg`);
    const info = {
      width: meta?.width || undefined,
      height: meta?.height || undefined,
      duration: meta?.duration || undefined,
    };
    if (info.width || info.height || info.duration) {
      form.append(`meta_${idx}`, JSON.stringify(info));
    }
  });
  return form;
}

function canvasThumb(source: CanvasImageSource, sw: number, sh: number): Promise<Blob | null> {
  if (!sw || !sh) return Promise.resolve(null);
  const maxSide = 1200;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.8));
}

function readMediaMetaAndThumb(file: File, kind: "photo" | "video"): Promise<MediaMetaResult> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    let settled = false;
    const done = (result: MediaMetaResult) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const guard = window.setTimeout(() => done({}), 6000);
    const finish = (result: MediaMetaResult) => { window.clearTimeout(guard); done(result); };

    if (kind === "photo") {
      const img = new window.Image();
      img.onload = async () => {
        const base = { width: img.naturalWidth, height: img.naturalHeight };
        try {
          const thumb = await canvasThumb(img, img.naturalWidth, img.naturalHeight);
          finish({ ...base, thumb: thumb || undefined });
        } catch { finish(base); }
      };
      img.onerror = () => finish({});
      img.src = url;
    } else {
      const video = document.createElement("video");
      video.preload = "auto";
      video.muted = true;
      video.playsInline = true;
      const base = (): MediaMetaResult => ({
        width: video.videoWidth || undefined,
        height: video.videoHeight || undefined,
        duration: Number.isFinite(video.duration) ? video.duration : undefined,
      });
      video.onloadeddata = () => {
        const target = Math.min(0.2, Number.isFinite(video.duration) && video.duration > 0 ? video.duration / 10 : 0.2);
        if (target <= 0) { finish(base()); return; }
        try { video.currentTime = target; } catch { finish(base()); }
      };
      video.onseeked = async () => {
        try {
          const thumb = await canvasThumb(video, video.videoWidth, video.videoHeight);
          finish({ ...base(), thumb: thumb || undefined });
        } catch { finish(base()); }
      };
      video.onerror = () => finish({});
      video.src = url;
    }
  });
}

function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

function GalleryEditor({
  cards,
  selected,
  dragKey,
  overKey,
  deleting,
  onToggleSelect,
  onClearSelection,
  onBulkDelete,
  onReverse,
  onOpenAlbum,
  dragProps,
  onMoveToEdge,
}: {
  cards: GalleryCard[];
  selected: Set<string>;
  dragKey: string | null;
  overKey: string | null;
  deleting: boolean;
  onToggleSelect: (key: string) => void;
  onClearSelection: () => void;
  onBulkDelete: () => void;
  onReverse: () => void;
  onOpenAlbum: (id: string) => void;
  dragProps: ReturnType<typeof usePointerReorder>["dragProps"];
  onMoveToEdge: (key: string, edge: "start" | "end") => void;
}) {
  if (cards.length === 0) {
    return (
      <div className="flex min-h-[420px] items-center justify-center px-6 py-16 text-center">
        <div>
          <p className="font-serif text-3xl text-[#5A534B]">Галерея пока пуста</p>
          <p className="mt-3 font-sans text-[14px] leading-7 text-[#7A7168]">Загрузите фото или видео в «Новые загрузки» — они появятся здесь.</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD5C9] bg-[#FBF8F3] px-5 py-4 sm:px-6">
        <div>
          <h2 className="font-serif text-3xl font-medium tracking-tight text-[#2B2520]">Вся галерея</h2>
          <p className="mt-1 font-sans text-[12px] text-[#7A7168]">
            {cards.length} карточек · перетащите, чтобы изменить порядок на сайте; галочкой можно выбрать несколько для удаления
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReverse}
            disabled={deleting || cards.length < 2}
            className="inline-flex items-center gap-2 border border-[#2B2520] px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2B2520] hover:bg-[#2B2520] hover:text-[#F6F3EE] disabled:opacity-40"
          >
            <ArrowUpDown className="h-4 w-4" />
            Отзеркалить порядок
          </button>
          <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.14em] text-[#2B2520]">
            Выбрано: {selected.size}
          </span>
          <button
            type="button"
            onClick={onBulkDelete}
            disabled={deleting || selected.size === 0}
            className="inline-flex items-center gap-2 border border-[#A14A3B] px-4 py-2.5 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A14A3B] hover:bg-[#A14A3B] hover:text-white disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
            Удалить выбранные{selected.size > 0 ? ` (${selected.size})` : ""}
          </button>
          <button
            type="button"
            onClick={onClearSelection}
            disabled={deleting}
            className="font-sans text-[12px] text-[#7A7168] underline underline-offset-4 hover:text-[#2B2520]"
          >
            Снять выбор
          </button>
        </div>
      </div>

      <MasonryGrid
        items={cards.filter((c) => c.cover)}
        keyOf={(c) => c.key}
        getRatio={(c) => {
          const cover = c.cover;
          return cover?.width && cover?.height ? cover.width / cover.height : cover?.kind === "video" ? 16 / 9 : 4 / 3;
        }}
        renderItem={(card, _index) => {
          const cover = card.cover;
          if (!cover) return null;
          const ratio = cover.width && cover.height ? `${cover.width} / ${cover.height}` : null;
          const badge = card.photos && card.videos
            ? `${card.photos} фото · ${card.videos} видео`
            : card.videos
              ? `${card.videos} видео`
              : `${card.photos} фото`;
          const isSelected = selected.has(card.key);
          return (
            <div
              key={card.key}
              {...dragProps(card.key)}
              className={`group relative block h-full w-full overflow-hidden cursor-grab select-none active:cursor-grabbing ${dragKey === card.key ? "opacity-50" : ""} ${overKey === card.key ? "outline outline-4 outline-[#8C7A5B]" : ""} ${isSelected ? "outline outline-4 outline-[#A14A3B]" : ""}`}
            >
              <div className="absolute right-2 top-2 z-10 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <button
                  type="button"
                  draggable={false}
                  onClick={(e) => { e.stopPropagation(); onMoveToEdge(card.key, "start"); }}
                  title="Переместить в начало"
                  aria-label="Переместить в начало"
                  className="bg-white/90 p-1.5 text-[#2B2520] shadow-sm hover:bg-white"
                >
                  <ChevronsUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  draggable={false}
                  onClick={(e) => { e.stopPropagation(); onMoveToEdge(card.key, "end"); }}
                  title="Переместить в конец"
                  aria-label="Переместить в конец"
                  className="bg-white/90 p-1.5 text-[#2B2520] shadow-sm hover:bg-white"
                >
                  <ChevronsDown className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                draggable={false}
                onClick={(e) => { e.stopPropagation(); onToggleSelect(card.key); }}
                aria-label={isSelected ? "Снять выбор" : "Выбрать"}
                className="absolute left-2 top-2 z-10 bg-white/90 p-1.5 text-[#2B2520] shadow-sm"
              >
                {isSelected ? <CheckSquare className="h-5 w-5 text-[#A14A3B]" /> : <Square className="h-5 w-5" />}
              </button>
              <div className="relative h-full w-full bg-[#EFEAE2]" style={ratio ? { aspectRatio: ratio } : undefined}>
                <img
                  src={cover.thumbSrc || cover.src}
                  alt=""
                  draggable={false}
                  loading="eager"
                  decoding="async"
                  className="h-full w-full object-contain"
                />
              </div>
              {!card.isSingle && (
                <>
                  <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1.5 bg-black/50 px-2.5 py-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-sm">
                    <Images className="h-3 w-3" />
                    {badge}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); if (card.id) onOpenAlbum(card.id); }}
                    className="absolute bottom-2 right-2 bg-white/90 px-2.5 py-1.5 font-sans text-[10px] font-semibold uppercase tracking-[0.14em] text-[#2B2520] opacity-0 shadow-sm transition-opacity group-hover:opacity-100"
                  >
                    Открыть →
                  </button>
                </>
              )}
            </div>
          );
        }}
      />
    </div>
  );
}
