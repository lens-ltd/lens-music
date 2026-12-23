import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { canInWorkspace } from '../../common/workspace-scope';
import { PERMISSIONS } from '../../constants/permission.constants';
import { VerificationFile } from '../../entities/verification-file.entity';
import { UUID } from '../../types/common.types';
import { AuditService } from '../audit/audit.service';
import { DOCUMENT_TYPES, documentTypeOf, readHead } from '../uploads/file-type';
import { PrivateFilesService } from '../uploads/private-files.service';

export type StoredFile = Pick<VerificationFile, 'name' | 'type' | 'sizeBytes' | 'storageKey'>;
export type ShownFile = Pick<VerificationFile, 'id' | 'name' | 'type' | 'sizeBytes'>;

/** The sender's name for the file, without anything unsafe to show or to save under. */
const safeName = (original: string): string => {
  // The browser sends UTF-8; the form parser reads it as latin1.
  const name = Buffer.from(original, 'latin1').toString('utf8');
  return (name.split(/[\\/]/).pop() ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069"<>:|?*]/g, '')
    .trim()
    .slice(0, 120);
};

/** That name with the ending of what the file really is. */
const shownName = (original: string, extension: string): string =>
  `${safeName(original).replace(/\.[^.]*$/, '') || 'document'}.${extension}`;

/**
 * Documents given as evidence (VER-1): identity papers, so they are kept in
 * private storage, opened only by the requester's workspace and by verifiers,
 * and every opening is written down.
 */
@Injectable()
export class VerificationFilesService {
  constructor(
    @InjectRepository(VerificationFile) private readonly files: Repository<VerificationFile>,
    private readonly storage: PrivateFilesService,
    private readonly audit: AuditService,
  ) {}

  /** Stores all the files, or none. The caller removes them again if it does not keep the request. */
  async store(uploads: Express.Multer.File[]): Promise<StoredFile[]> {
    const checked = await Promise.all(
      uploads.map(async (upload) => ({ upload, kind: documentTypeOf(await readHead(upload.path)) })),
    );
    const wrong = checked.find(({ kind }) => !kind);
    if (wrong) throw new BadRequestException(`"${safeName(wrong.upload.originalname)}" is not a PDF, JPEG or PNG file`);

    const stored: StoredFile[] = [];
    try {
      for (const { upload, kind } of checked) {
        const { type, extension } = DOCUMENT_TYPES[kind!];
        const file = {
          name: shownName(upload.originalname, extension),
          type,
          sizeBytes: upload.size,
          storageKey: `verification/${randomUUID()}`,
        };
        // Listed first: a save that fails half-way may still have left something.
        stored.push(file);
        await this.storage.save(file.storageKey, upload.path);
      }
    } catch (error) {
      await this.discard(stored);
      throw error;
    }
    return stored;
  }

  async discard(stored: StoredFile[]): Promise<void> {
    await Promise.allSettled(stored.map(({ storageKey }) => this.storage.remove(storageKey)));
  }

  private mayOpen(file: Pick<VerificationFile, 'workspaceId'>, actor: AuthUser): boolean {
    return (
      Boolean(actor.permissions?.includes(PERMISSIONS.VERIFY_CONTRIBUTOR)) || canInWorkspace(actor, file.workspaceId, 'EDIT')
    );
  }

  /** Adds to each request the files the reader may open. */
  async addTo<T extends { id: UUID }>(requests: T[], actor: AuthUser): Promise<Array<T & { files: ShownFile[] }>> {
    const files = requests.length
      ? await this.files.find({ where: requests.map(({ id }) => ({ requestId: id })), order: { createdAt: 'ASC', name: 'ASC' } })
      : [];
    return requests.map((request) => ({
      ...request,
      files: files
        .filter((file) => file.requestId === request.id && this.mayOpen(file, actor))
        .map(({ id, name, type, sizeBytes }) => ({ id, name, type, sizeBytes })),
    }));
  }

  async open(requestId: UUID, fileId: UUID, actor: AuthUser, ip: string) {
    const file = await this.files.findOne({ where: { id: fileId, requestId } });
    if (!file) throw new NotFoundException('File not found');
    if (!this.mayOpen(file, actor)) throw new ForbiddenException('You cannot open this file');
    const stored = await this.storage.open(file.storageKey);
    if (!stored) throw new NotFoundException('File not found');
    await this.audit.record({
      actorId: actor.id,
      actorEmail: actor.email ?? null,
      action: 'verification.openFile',
      method: 'GET',
      route: 'verification-requests/:id/files/:fileId',
      entityType: 'verification',
      entityId: requestId,
      changes: null,
      params: { fileId },
      ip,
    });
    return { file, stream: stored.stream };
  }
}
