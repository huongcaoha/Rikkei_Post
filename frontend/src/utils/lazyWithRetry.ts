import React, { lazy } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'rkp_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Unable to preload CSS') ||
    msg.includes('ChunkLoadError')
  );
}

/**
 * Tự động reload trang tối đa 1 lần trong mỗi 15 giây khi chunk cũ (sau khi deploy bản mới)
 * trả về 404, giúp trình duyệt nạp lại index.html mới thay vì màn hình trắng.
 */
export function attemptChunkReloadOnce(): boolean {
  try {
    const raw = sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastAt = raw ? Number(raw) : 0;
    const now = Date.now();
    if (!lastAt || Number.isNaN(lastAt) || now - lastAt > RELOAD_COOLDOWN_MS) {
      sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // Bỏ qua nếu sessionStorage không khả dụng
  }
  return false;
}

export function clearChunkReloadFlag(): void {
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await factory();
      clearChunkReloadFlag();
      return mod;
    } catch (error) {
      if (isChunkLoadError(error) && attemptChunkReloadOnce()) {
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
