const ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeVideoId(input: string): string | null {
  const value = input.trim();
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return ID_RE.test(value) ? value : null;
  }

  if (url.protocol !== "https:") return null;

  const host = url.hostname.toLowerCase();
  let id: string | null = null;

  if (host === "youtu.be") {
    id = url.pathname.slice(1).split("/")[0] ?? null;
  } else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (url.pathname.startsWith("/shorts/")) id = url.pathname.split("/")[2] ?? null;
  }

  return id && ID_RE.test(id) ? id : null;
}

export function youtubeWatchUrl(id: string, startSeconds?: number | null): string {
  return `https://www.youtube.com/watch?v=${id}` +
    (startSeconds && startSeconds > 0 ? `&t=${Math.floor(startSeconds)}s` : "");
}
