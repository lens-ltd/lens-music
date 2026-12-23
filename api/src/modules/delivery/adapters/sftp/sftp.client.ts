import { createHash, timingSafeEqual } from 'crypto';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { connect, Socket } from 'net';
import { posix } from 'path';
import { Client, FileEntryWithStats, SFTPWrapper } from 'ssh2';
import { pipeline } from 'stream/promises';
import { RemoteFile } from '../delivery-adapter.interface';
import { HostPolicy, hostProblem, publicLookup } from '../partner-hosts';

export interface SftpTarget {
  host: string;
  port: number;
  username: string;
  privateKey: string;
  /** `SHA256:…`, as `ssh-keygen -lf` prints it. The server must show this key. */
  hostKey: string;
  policy: HostPolicy;
  connectTimeoutMs?: number;
}

/** The server or the setup is wrong: trying again changes nothing. */
export class SftpSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SftpSetupError';
  }
}

export const hostKeyFingerprint = (key: Buffer): string =>
  `SHA256:${createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`;

const isSame = (a: string, b: string): boolean => {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
};

/** Opens the socket, and checks the address it uses, before any SSH is spoken. */
function openSocket({ host, port, policy }: SftpTarget, timeoutMs: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port, lookup: publicLookup(policy) as never });
    const timer = setTimeout(() => socket.destroy(new Error('connection timed out')), timeoutMs);
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.removeAllListeners('error');
      resolve(socket);
    });
  });
}

/** One SFTP session. Always close it. */
export class SftpSession {
  private readonly made = new Set<string>();

  private constructor(
    private readonly client: Client,
    private readonly sftp: SFTPWrapper,
    /** Rejects when the connection is lost, so nothing waits on it for ever. */
    private readonly lost: Promise<never>,
  ) {}

  static async open(target: SftpTarget): Promise<SftpSession> {
    const problem = hostProblem(target.host, target.policy);
    if (problem) throw new SftpSetupError(problem);
    const timeoutMs = target.connectTimeoutMs ?? 20_000;
    const sock = await openSocket(target, timeoutMs).catch((error: Error) => {
      if (error.name === 'PrivateAddressError') throw new SftpSetupError(error.message);
      throw error;
    });

    const client = new Client();
    let shown: string | undefined;
    const lost = new Promise<never>((_resolve, reject) => {
      client.on('error', reject);
      client.on('close', () => reject(new Error('The connection to the partner was lost')));
    });
    lost.catch(() => undefined);
    try {
      const sftp = await Promise.race([
        lost,
        new Promise<SFTPWrapper>((resolve, reject) => {
          client.on('ready', () =>
            client.sftp((error, wrapper) => (error ? reject(error) : resolve(wrapper))),
          );
          client.connect({
            sock,
            username: target.username,
            // A key in one line of a settings file has its line breaks written out.
            privateKey: target.privateKey.replace(/\\n/g, '\n'),
            readyTimeout: timeoutMs,
            keepaliveInterval: 10_000,
            keepaliveCountMax: 3,
            hostVerifier: (key: Buffer) => {
              shown = hostKeyFingerprint(key);
              return isSame(shown, target.hostKey);
            },
          });
        }),
      ]);
      return new SftpSession(client, sftp, lost);
    } catch (error) {
      client.destroy();
      sock.destroy();
      if (shown && !isSame(shown, target.hostKey)) {
        throw new SftpSetupError(
          `The server showed another key (${shown}) than the one on record. Ask the partner before changing it`,
        );
      }
      const { level, message } = error as Error & { level?: string };
      if (level === 'client-authentication') {
        throw new SftpSetupError('The server refused the user name or key');
      }
      if (/privateKey|private key/i.test(message)) {
        throw new SftpSetupError('The credential is not a private key that can be read');
      }
      throw error;
    }
  }

  close(): void {
    this.client.end();
  }

  private run<T>(call: (done: (error: Error | null | undefined, value?: T) => void) => void): Promise<T> {
    return Promise.race([
      this.lost,
      new Promise<T>((resolve, reject) => {
        call((error, value) => (error ? reject(error) : resolve(value as T)));
      }),
    ]);
  }

  /** The size of a file, or null when it is not there. */
  async size(path: string): Promise<number | null> {
    try {
      return (await this.run<{ size: number }>((done) => this.sftp.stat(path, done))).size;
    } catch (error) {
      if ((error as { code?: number }).code === 2) return null;
      throw error;
    }
  }

  /** The plain files in a folder, oldest first. Names that could lead elsewhere are left out. */
  async list(folder: string): Promise<RemoteFile[]> {
    const entries = (await this.run<FileEntryWithStats[]>((done) => this.sftp.readdir(folder, done))) ?? [];
    return entries
      .filter(({ filename, attrs }) => attrs.isFile() && /^[^/\\\0]{1,255}$/.test(filename))
      .map(({ filename, attrs }) => ({ name: filename, sizeBytes: attrs.size, modifiedAt: attrs.mtime }))
      .sort((a, b) => a.modifiedAt - b.modifiedAt || a.name.localeCompare(b.name));
  }

  /** A whole file, up to a limit that is checked on the bytes that arrive. */
  async read(path: string, maxBytes: number): Promise<Buffer> {
    const chunks: Buffer[] = [];
    let size = 0;
    const stream = this.sftp.createReadStream(path);
    await Promise.race([
      this.lost,
      (async () => {
        for await (const chunk of stream) {
          size += (chunk as Buffer).length;
          if (size > maxBytes) throw new Error('The file is larger than Lens accepts');
          chunks.push(chunk as Buffer);
        }
      })(),
    ]);
    return Buffer.concat(chunks);
  }

  async makeDirectory(path: string): Promise<void> {
    if (path === '.' || path === '/' || this.made.has(path)) return;
    if ((await this.size(path)) === null) {
      await this.makeDirectory(posix.dirname(path));
      await this.run<void>((done) => this.sftp.mkdir(path, (error) => done(error)));
    }
    this.made.add(path);
  }

  /** Uploads under a temporary name, checks the size, then gives the file its name. */
  async upload(from: string, to: string): Promise<void> {
    await this.makeDirectory(posix.dirname(to));
    const temporary = `${to}.part`;
    const { size } = await stat(from);
    await Promise.race([
      this.lost,
      pipeline(createReadStream(from), this.sftp.createWriteStream(temporary)),
    ]);
    const arrived = await this.size(temporary);
    if (arrived !== size) {
      throw new Error(`${posix.basename(to)} arrived incomplete (${arrived ?? 0} of ${size} bytes)`);
    }
    await this.run<void>((done) => this.sftp.rename(temporary, to, (error) => done(error)));
  }
}
