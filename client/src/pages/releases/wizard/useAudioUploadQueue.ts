import { useCallback, useEffect, useRef, useState } from 'react';
import store from 'store';
import { API_URL } from '@/constants/environments.constants';
import { isLosslessFile, MAX_AUDIO_BYTES } from './wizard.helpers';

export type UploadStatus = 'queued' | 'uploading' | 'saving' | 'done' | 'failed';

export interface UploadItem {
  id: string;
  name: string;
  size: number;
  /** 0 to 100, of the upload to storage. */
  progress: number;
  status: UploadStatus;
  /** A message key under `wizard.upload.error`, or the server's own words. */
  error?: string;
}

interface Uploaded {
  secureUrl: string;
  publicId: string;
  bytes: number;
  originalFilename: string;
}

const CONCURRENT_UPLOADS = 2;

const authHeaders = (): Record<string, string> => {
  const token = store.get('token') as string | undefined;
  return token ? { authorization: `Bearer ${token}` } : {};
};

const readMessage = async (response: Response, fallback: string) => {
  try {
    const body = await response.json();
    return typeof body?.message === 'string' ? body.message : fallback;
  } catch {
    return fallback;
  }
};

/**
 * Uploads dropped audio files straight to storage, two at a time, and turns
 * each into a track in drop order (WIZ-35). It lives above the wizard steps,
 * so uploads carry on while the artist fills in Details.
 */
export const useAudioUploadQueue = ({
  releaseId,
  onTracksChanged,
}: {
  releaseId: string;
  onTracksChanged: () => void;
}) => {
  const [items, setItems] = useState<UploadItem[]>([]);
  const files = useRef(new Map<string, File>());
  const requests = useRef(new Map<string, XMLHttpRequest>());
  const mounted = useRef(true);
  const changed = useRef(onTracksChanged);
  changed.current = onTracksChanged;

  useEffect(() => {
    mounted.current = true;
    const open = requests.current;
    return () => {
      mounted.current = false;
      open.forEach((request) => request.abort());
    };
  }, []);

  const patch = useCallback((id: string, next: Partial<UploadItem>) => {
    if (!mounted.current) return;
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...next } : item)),
    );
  }, []);

  const uploadOne = useCallback(
    async (id: string, file: File): Promise<Uploaded> => {
      const signed = await fetch(`${API_URL}/releases/${releaseId}/audio/sign`, {
        headers: authHeaders(),
      });
      if (!signed.ok) throw new Error(await readMessage(signed, 'sign'));
      const signature = (await signed.json()).data as {
        signature: string;
        timestamp: number;
        cloudName: string;
        apiKey: string;
        folder: string;
      };

      patch(id, { status: 'uploading', progress: 0 });
      return new Promise<Uploaded>((resolve, reject) => {
        const request = new XMLHttpRequest();
        requests.current.set(id, request);
        request.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            patch(id, { progress: Math.round((event.loaded / event.total) * 100) });
          }
        };
        const finish = () => requests.current.delete(id);
        request.onload = () => {
          finish();
          try {
            const body = JSON.parse(request.responseText);
            if (request.status >= 200 && request.status < 300) {
              resolve({
                secureUrl: body.secure_url,
                publicId: body.public_id,
                bytes: body.bytes,
                originalFilename: file.name,
              });
            } else {
              reject(new Error(body?.error?.message || 'storage'));
            }
          } catch {
            reject(new Error('storage'));
          }
        };
        request.onerror = () => {
          finish();
          reject(new Error('network'));
        };
        request.onabort = () => {
          finish();
          reject(new Error('cancelled'));
        };
        const form = new FormData();
        form.append('file', file);
        form.append('api_key', signature.apiKey);
        form.append('timestamp', String(signature.timestamp));
        form.append('signature', signature.signature);
        form.append('folder', signature.folder);
        request.open(
          'POST',
          `https://api.cloudinary.com/v1_1/${signature.cloudName}/video/upload`,
        );
        request.send(form);
      });
    },
    [patch, releaseId],
  );

  const register = useCallback(
    async (uploaded: Uploaded) => {
      const response = await fetch(`${API_URL}/releases/${releaseId}/tracks/bulk`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: [uploaded] }),
      });
      if (!response.ok) throw new Error(await readMessage(response, 'save'));
    },
    [releaseId],
  );

  /** Uploads a batch; tracks are created in the order the files were given. */
  const run = useCallback(
    async (batch: { id: string; file: File }[]) => {
      const waiting = [...batch];
      const results = new Map<string, Promise<Uploaded>>();
      const settle = new Map<string, { resolve: (value: Uploaded) => void; reject: (reason: Error) => void }>();
      for (const { id } of batch) {
        const promise = new Promise<Uploaded>((resolve, reject) =>
          settle.set(id, { resolve, reject }),
        );
        // Handled below, in order; this stops an "unhandled rejection" meanwhile.
        promise.catch(() => undefined);
        results.set(id, promise);
      }
      const worker = async () => {
        for (let next = waiting.shift(); next; next = waiting.shift()) {
          try {
            settle.get(next.id)!.resolve(await uploadOne(next.id, next.file));
          } catch (error) {
            settle.get(next.id)!.reject(error as Error);
          }
        }
      };
      void Promise.all(Array.from({ length: CONCURRENT_UPLOADS }, worker));

      for (const { id } of batch) {
        try {
          const uploaded = await results.get(id)!;
          patch(id, { status: 'saving', progress: 100 });
          await register(uploaded);
          patch(id, { status: 'done' });
          files.current.delete(id);
          if (mounted.current) changed.current();
        } catch (error) {
          const message = (error as Error).message;
          if (message === 'cancelled') continue;
          patch(id, { status: 'failed', error: message });
        }
      }
    },
    [patch, register, uploadOne],
  );

  const add = useCallback(
    (dropped: File[]) => {
      const accepted: { id: string; file: File }[] = [];
      const next: UploadItem[] = dropped.map((file, index) => {
        const id = `${Date.now()}-${index}-${file.name}`;
        const base = { id, name: file.name, size: file.size, progress: 0 };
        if (!isLosslessFile(file)) {
          return { ...base, status: 'failed' as const, error: 'format' };
        }
        if (file.size > MAX_AUDIO_BYTES) {
          return { ...base, status: 'failed' as const, error: 'tooLarge' };
        }
        files.current.set(id, file);
        accepted.push({ id, file });
        return { ...base, status: 'queued' as const };
      });
      setItems((current) => [...current, ...next]);
      if (accepted.length > 0) void run(accepted);
    },
    [run],
  );

  const retry = useCallback(
    (id: string) => {
      const file = files.current.get(id);
      if (!file) return;
      patch(id, { status: 'queued', progress: 0, error: undefined });
      void run([{ id, file }]);
    },
    [patch, run],
  );

  const dismiss = useCallback((id: string) => {
    requests.current.get(id)?.abort();
    files.current.delete(id);
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const active = items.filter((item) =>
    ['queued', 'uploading', 'saving'].includes(item.status),
  ).length;

  return {
    /** Files still on their way, or that failed; finished ones are tracks. */
    items: items.filter((item) => item.status !== 'done'),
    add,
    retry,
    dismiss,
    isUploading: active > 0,
    canRetry: (id: string) => files.current.has(id),
  };
};
