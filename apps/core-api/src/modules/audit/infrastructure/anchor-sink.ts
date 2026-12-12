import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

export interface Anchor {
  seq: number;
  hash: string;
  anchoredAt: string;
}

/**
 * Where head hashes are copied outside the database. Production uses object-locked storage through the
 * object storage port (T-04-08, provider chosen at contracting, D-02); development appends to a local file.
 */
export interface AnchorSink {
  put(anchor: Anchor): Promise<void>;
}

export class FileAnchorSink implements AnchorSink {
  constructor(private readonly dir: string) {}
  async put(anchor: Anchor): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await appendFile(join(this.dir, 'anchors.jsonl'), `${JSON.stringify(anchor)}\n`, 'utf8');
  }
}

export class MemoryAnchorSink implements AnchorSink {
  readonly anchors: Anchor[] = [];
  async put(anchor: Anchor): Promise<void> {
    this.anchors.push(anchor);
  }
}
