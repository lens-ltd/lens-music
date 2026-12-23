import { generateKeyPairSync } from 'crypto';
import * as fs from 'fs';
import { AddressInfo } from 'net';
import { join, normalize } from 'path';
import { Connection, Server, utils } from 'ssh2';
import { hostKeyFingerprint } from '../../src/modules/delivery/adapters/sftp/sftp.client';

const { OPEN_MODE, STATUS_CODE, flagsToString } = utils.sftp;

export const newPrivateKey = (): string =>
  generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  }).privateKey;

export interface TestSftpServer {
  port: number;
  hostKey: string;
  /** Final names, in the order files got them. */
  named: string[];
  /** Called before each write; may throw the connection away. */
  onWrite?: (connection: Connection, path: string) => void;
  /** Writes are confirmed and thrown away. */
  loseBytes: boolean;
  connections: number;
  close(): Promise<void>;
}

/** An SFTP server on this machine that keeps its files under `root`. */
export async function startSftpServer(root: string, clientKey: string): Promise<TestSftpServer> {
  const serverKey = newPrivateKey();
  const allowed = utils.parseKey(clientKey) as ReturnType<typeof utils.parseKey> & {
    getPublicSSH(): Buffer;
    verify(data: Buffer, signature: Buffer, algorithm?: string): boolean;
  };
  const open = new Set<Connection>();
  const state = {
    named: [] as string[],
    loseBytes: false,
    connections: 0,
    hostKey: hostKeyFingerprint(
      (utils.parseKey(serverKey) as { getPublicSSH(): Buffer }).getPublicSSH(),
    ),
  } as TestSftpServer;
  const local = (path: string) => join(root, normalize(`/${path}`));

  const server = new Server({ hostKeys: [serverKey] }, (connection) => {
    open.add(connection);
    connection.on('close', () => open.delete(connection)).on('error', () => undefined);
    connection.on('authentication', (auth) => {
      const isAllowed =
        auth.method === 'publickey' &&
        auth.username === 'lens' &&
        auth.key.data.equals(allowed.getPublicSSH()) &&
        (!auth.signature || allowed.verify(auth.blob as Buffer, auth.signature, auth.hashAlgo));
      if (isAllowed) auth.accept();
      else auth.reject(['publickey']);
    });
    connection.on('ready', () => {
      state.connections += 1;
      connection.on('session', (accept) =>
        accept().on('sftp', (acceptSftp) => {
          const sftp = acceptSftp();
          const handles = new Map<number, { fd?: number; path: string; names?: string[] }>();
          let next = 0;
          const handle = (entry: { fd?: number; path: string; names?: string[] }) => {
            handles.set((next += 1), entry);
            const buffer = Buffer.alloc(4);
            buffer.writeUInt32BE(next);
            return buffer;
          };
          const attempt = (id: number, work: () => void) => {
            try {
              work();
            } catch (error) {
              const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
              sftp.status(id, missing ? STATUS_CODE.NO_SUCH_FILE : STATUS_CODE.FAILURE);
            }
          };
          const done = (id: number, work: () => void) =>
            attempt(id, () => {
              work();
              sftp.status(id, STATUS_CODE.OK);
            });
          const attributes = (path: string) => {
            const { mode, uid, gid, size, atimeMs, mtimeMs } = fs.statSync(path);
            return { mode, uid, gid, size, atime: atimeMs / 1000, mtime: mtimeMs / 1000 };
          };
          sftp.on('OPEN', (id, path, flags) =>
            attempt(id, () => {
              const mode = flags & OPEN_MODE.WRITE ? (flagsToString(flags) ?? 'w') : 'r';
              sftp.handle(id, handle({ fd: fs.openSync(local(path), mode), path }));
            }),
          );
          sftp.on('WRITE', (id, key, offset, data) => {
            const { fd, path } = handles.get(key.readUInt32BE())!;
            state.onWrite?.(connection, path);
            done(id, () => {
              if (!state.loseBytes) fs.writeSync(fd!, data, 0, data.length, offset);
            });
          });
          sftp.on('READ', (id, key, offset, length) =>
            attempt(id, () => {
              const buffer = Buffer.alloc(length);
              const read = fs.readSync(handles.get(key.readUInt32BE())!.fd!, buffer, 0, length, offset);
              if (read) sftp.data(id, buffer.subarray(0, read));
              else sftp.status(id, STATUS_CODE.EOF);
            }),
          );
          sftp.on('FSETSTAT', (id) => sftp.status(id, STATUS_CODE.OK));
          sftp.on('CLOSE', (id, key) =>
            done(id, () => {
              const { fd } = handles.get(key.readUInt32BE())!;
              if (fd !== undefined) fs.closeSync(fd);
            }),
          );
          const stat = (id: number, path: string) =>
            attempt(id, () => sftp.attrs(id, attributes(local(path)) as never));
          sftp.on('STAT', stat).on('LSTAT', stat);
          sftp.on('FSTAT', (id, key) => stat(id, handles.get(key.readUInt32BE())!.path));
          sftp.on('MKDIR', (id, path) => done(id, () => fs.mkdirSync(local(path))));
          sftp.on('RENAME', (id, from, to) =>
            done(id, () => {
              fs.renameSync(local(from), local(to));
              state.named.push(to);
            }),
          );
          sftp.on('OPENDIR', (id, path) =>
            attempt(id, () => sftp.handle(id, handle({ path, names: fs.readdirSync(local(path)) }))),
          );
          sftp.on('READDIR', (id, key) =>
            attempt(id, () => {
              const entry = handles.get(key.readUInt32BE())!;
              if (!entry.names?.length) return void sftp.status(id, STATUS_CODE.EOF);
              const names = entry.names.splice(0);
              sftp.name(
                id,
                names.map((filename) => ({
                  filename,
                  longname: filename,
                  attrs: attributes(join(local(entry.path), filename)),
                })) as never,
              );
            }),
          );
        }),
      );
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  state.port = (server.address() as AddressInfo).port;
  state.close = () =>
    new Promise((resolve) => {
      server.close(() => resolve());
      open.forEach((connection) => connection.end());
    });
  return state;
}
