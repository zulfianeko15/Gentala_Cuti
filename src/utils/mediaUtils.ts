export type LandingMediaType = 'gambar' | 'video';

export type ResolvedLandingMedia =
  | { kind: 'image'; srcUrl: string }
  | { kind: 'youtube'; embedUrl: string; autoplayEmbedUrl: string; videoId: string }
  | { kind: 'drive_video'; embedUrl: string; streamUrl: string; fileId: string }
  | { kind: 'video_file'; srcUrl: string }
  | { kind: 'invalid' };

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function isSafeMediaUrl(rawUrl: string): boolean {
  const s = String(rawUrl || '').trim();
  if (!s) return false;
  if (s.startsWith('/') && !s.startsWith('//')) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractYouTubeVideoId(rawUrl: string): string | null {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  let parsed: URL;
  try {
    parsed = new URL(s);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  let candidate = '';
  const pathParts = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = pathParts[0] || '';
  } else if (pathParts[0] === 'watch' || parsed.searchParams.has('v')) {
    candidate = parsed.searchParams.get('v') || '';
  } else if (
    pathParts[0] === 'embed' ||
    pathParts[0] === 'shorts' ||
    pathParts[0] === 'live' ||
    pathParts[0] === 'v'
  ) {
    candidate = pathParts[1] || '';
  }

  return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  const apiMatch = s.match(/^\/api\/drive-(?:image|video)\/([-\w]{10,})/);
  if (apiMatch) return apiMatch[1];
  const lh3Match = s.match(/lh3\.googleusercontent\.com\/d\/([-\w]{10,})/);
  if (lh3Match) return lh3Match[1];
  const fileMatch = s.match(/drive\.google\.com\/file\/d\/([-\w]{10,})/);
  if (fileMatch) return fileMatch[1];
  const idParamMatch = s.match(/drive\.google\.com\/.*[?&]id=([-\w]{10,})/);
  if (idParamMatch) return idParamMatch[1];
  return null;
}

export function isDirectVideoFileUrl(rawUrl: string): boolean {
  const clean = String(rawUrl || '')
    .trim()
    .split(/[?#]/)[0]
    .toLowerCase();
  return /\.(mp4|webm|ogg|mov|m4v)$/.test(clean);
}

export function resolveLandingMedia(
  rawUrl: string | undefined,
  explicitType?: LandingMediaType
): ResolvedLandingMedia {
  const s = String(rawUrl || '').trim();
  if (!s || !isSafeMediaUrl(s)) {
    return { kind: 'invalid' };
  }

  const ytId = extractYouTubeVideoId(s);
  if (ytId) {
    return {
      kind: 'youtube',
      videoId: ytId,
      embedUrl: `https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`,
      autoplayEmbedUrl: `https://www.youtube.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&rel=0&modestbranding=1`,
    };
  }

  if (explicitType === 'video' || isDirectVideoFileUrl(s)) {
    const driveId = extractGoogleDriveFileId(s);
    if (driveId) {
      return {
        kind: 'drive_video',
        fileId: driveId,
        streamUrl: `/api/drive-video/${driveId}`,
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      };
    }
    return { kind: 'video_file', srcUrl: s };
  }

  return { kind: 'image', srcUrl: s };
}
