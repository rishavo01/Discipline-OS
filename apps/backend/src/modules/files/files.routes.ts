import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { AppConfig } from '../../config.js';
import type { DataStore } from '../../repositories/store.js';
import { sha256Buffer } from '../../lib/crypto.js';
import { AppError } from '../../middleware/errorHandler.js';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/x-m4a',
  'audio/aac',
]);

const uploadMetaSchema = z.object({
  id: z.string().min(4).max(128).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(1).max(200),
  prompt: z.string().max(1000).default(''),
  durationSeconds: z.coerce.number().int().min(0).max(7200).default(0),
});

function safeResolveStoragePath(baseDir: string, storageKey: string): string {
  // Strictly allow only safe UUID/alphanumeric nested key without traversal segments
  if (!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/.test(storageKey) || storageKey.includes('..')) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid storage path');
  }
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, storageKey);
  if (!target.startsWith(`${resolvedBase}${path.sep}`)) {
    throw new AppError(400, 'PATH_TRAVERSAL_BLOCKED', 'Blocked invalid path');
  }
  return target;
}

export function createFilesRouter(store: DataStore, config: AppConfig): Router {
  const router = Router();

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.MAX_UPLOAD_MB * 1024 * 1024,
      files: 1,
    },
  });

  // List authenticated user's voice recordings
  router.get('/voice', async (req, res, next) => {
    try {
      const items = await store.listVoiceRecordingsMeta(req.auth!.user.id);
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  // Upload private English speaking recording to dedicated persistent volume
  router.post('/voice', upload.single('audio'), async (req, res, next) => {
    try {
      const file = req.file;
      if (!file) {
        throw new AppError(400, 'MISSING_FILE', 'Audio file is required');
      }

      const normalizedMime = file.mimetype.split(';')[0].trim().toLowerCase();
      if (!ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
        throw new AppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          `Unsupported audio format: ${normalizedMime}`
        );
      }

      const metaInput = uploadMetaSchema.parse(req.body);
      const userId = req.auth!.user.id;
      const id = metaInput.id ?? `rec_${crypto.randomUUID()}`;
      const ext =
        normalizedMime.includes('mp4') || normalizedMime.includes('m4a')
          ? 'm4a'
          : normalizedMime.includes('mpeg')
            ? 'mp3'
            : normalizedMime.includes('wav')
              ? 'wav'
              : normalizedMime.includes('ogg')
                ? 'ogg'
                : 'webm';

      const storageKey = `${userId}/${crypto.randomUUID()}.${ext}`;
      const targetPath = safeResolveStoragePath(config.resolvedStorageDir, storageKey);

      await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
      await fs.writeFile(targetPath, file.buffer, { mode: 0o600 });

      const nowIso = new Date().toISOString();
      const saved = await store.saveVoiceRecordingMeta({
        id,
        userId,
        date: metaInput.date,
        title: metaInput.title,
        prompt: metaInput.prompt,
        durationSeconds: metaInput.durationSeconds,
        mimeType: normalizedMime,
        fileSizeBytes: file.size,
        storageKey,
        sha256: sha256Buffer(file.buffer),
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      });

      res.status(201).json({ item: saved });
    } catch (err) {
      next(err);
    }
  });

  // Authenticated private audio stream / download (never publicly accessible)
  router.get('/voice/:id/download', async (req, res, next) => {
    try {
      const meta = await store.getVoiceRecordingMeta(
        req.auth!.user.id,
        String(req.params.id)
      );
      if (!meta) {
        throw new AppError(404, 'RECORDING_NOT_FOUND', 'Recording not found');
      }

      const filePath = safeResolveStoragePath(config.resolvedStorageDir, meta.storageKey);
      const buf = await fs.readFile(filePath);
      res.setHeader('Content-Type', meta.mimeType);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buf);
    } catch (err) {
      next(err);
    }
  });

  // Delete voice recording metadata and disk file
  router.delete('/voice/:id', async (req, res, next) => {
    try {
      const userId = req.auth!.user.id;
      const id = String(req.params.id);
      const meta = await store.getVoiceRecordingMeta(userId, id);
      if (!meta) {
        throw new AppError(404, 'RECORDING_NOT_FOUND', 'Recording not found');
      }

      await store.deleteVoiceRecordingMeta(userId, id);
      const filePath = safeResolveStoragePath(config.resolvedStorageDir, meta.storageKey);
      await fs.unlink(filePath).catch(() => {});
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
