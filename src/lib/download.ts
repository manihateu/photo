export type ArchiveKind = "photos" | "videos" | "all";

export function triggerDownload(src: string) {
  const url = new URL(src, window.location.origin);
  url.searchParams.set("download", "1");
  const a = document.createElement("a");
  a.href = url.toString();
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function submitArchiveByIds(ids: string[]) {
  if (ids.length === 0) return;
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/api/archive";
  form.style.display = "none";
  for (const id of ids) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "id";
    input.value = id;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

export function downloadAll(kind: ArchiveKind) {
  const a = document.createElement("a");
  a.href = `/api/archive?all=${encodeURIComponent(kind)}`;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function prettyFileName(file: string) {
  const base = file.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return base || file;
}
