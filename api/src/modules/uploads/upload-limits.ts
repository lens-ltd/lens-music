import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import type { Request } from 'express';
import { rm } from 'fs/promises';
import { diskStorage, memoryStorage } from 'multer';
import { tmpdir } from 'os';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';

const MB = 1024 * 1024;

export const MAX_AUDIO_UPLOAD_BYTES = 100 * MB;
export const MAX_REPORT_BYTES = 100 * MB;
export const MAX_COVER_BYTES = 20 * MB;
export const MAX_DOCUMENT_BYTES = 10 * MB;
export const MAX_DOCUMENTS = 3;
/** The largest master that can be registered after a direct upload. */
export const MAX_MASTER_BYTES = 2 * 1024 * MB;

const counts = { files: 1, fields: 5, fieldSize: 10 * 1024, parts: 6 };

/** Masters go to a temporary file: a few at once would not fit in memory. */
export const AUDIO_UPLOAD: MulterOptions = {
  storage: diskStorage({ destination: tmpdir() }),
  limits: { ...counts, fileSize: MAX_AUDIO_UPLOAD_BYTES },
};

/** A sales report, packed or not. */
export const REPORT_UPLOAD: MulterOptions = {
  storage: diskStorage({ destination: tmpdir() }),
  limits: { ...counts, fileSize: MAX_REPORT_BYTES },
};

export const COVER_UPLOAD: MulterOptions = {
  storage: memoryStorage(),
  limits: { ...counts, fileSize: MAX_COVER_BYTES },
};

/** Evidence for a verification: up to three documents beside ten links and a note. */
export const DOCUMENTS_UPLOAD: MulterOptions = {
  storage: diskStorage({ destination: tmpdir() }),
  limits: { files: MAX_DOCUMENTS, fields: 12, fieldSize: 10 * 1024, parts: MAX_DOCUMENTS + 12, fileSize: MAX_DOCUMENT_BYTES },
};

/** Deletes the temporary files once the request is over, however it ended. List it before the interceptor that reads them. */
@Injectable()
export class RemoveTemporaryFile implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      finalize(() => {
        const files = [request.file, ...(Array.isArray(request.files) ? request.files : [])];
        for (const file of files) if (file?.path) void rm(file.path, { force: true }).catch(() => undefined);
      }),
    );
  }
}
