import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EmailPort, PortHealth, SmsPort } from '../application/ports';

/** Synthetic test contacts only (doc 21 rule; OD-21): reserved .test/.invalid domains, +966 50000 range. */
export const isSyntheticPhone = (to: string) => to.startsWith('+96650000');
export const isSyntheticEmail = (to: string) => /\.(test|invalid)$/i.test(to);

async function writeMessage(dir: string, kind: string, body: object): Promise<void> {
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
  await writeFile(file, JSON.stringify({ ...body, synthetic: true }, null, 2), 'utf8');
}

/**
 * Development SMS: writes each message to a local folder and refuses anything but synthetic numbers, so
 * no real person can be contacted before a provider is approved (T-10-02).
 */
export class DevOutboxSmsAdapter implements SmsPort {
  constructor(private readonly dir: string) {}
  async send(m: Parameters<SmsPort['send']>[0]): Promise<void> {
    if (!isSyntheticPhone(m.to)) throw new Error('development SMS adapter: synthetic numbers only');
    await writeMessage(this.dir, 'sms', { channel: 'sms', ...m });
  }
  async health(): Promise<PortHealth> {
    return { port: 'sms', adapter: 'dev-outbox', status: 'development' };
  }
}

export class DevOutboxEmailAdapter implements EmailPort {
  constructor(private readonly dir: string) {}
  async send(m: Parameters<EmailPort['send']>[0]): Promise<void> {
    if (!isSyntheticEmail(m.to))
      throw new Error('development email adapter: synthetic addresses only');
    await writeMessage(this.dir, 'email', { channel: 'email', ...m });
  }
  async health(): Promise<PortHealth> {
    return { port: 'email', adapter: 'dev-outbox', status: 'development' };
  }
}

/** Test doubles that keep messages in memory. */
export class MemorySmsAdapter implements SmsPort {
  readonly sent: Array<Parameters<SmsPort['send']>[0]> = [];
  async send(m: Parameters<SmsPort['send']>[0]): Promise<void> {
    this.sent.push(m);
  }
  async health(): Promise<PortHealth> {
    return { port: 'sms', adapter: 'memory', status: 'development' };
  }
}

export class MemoryEmailAdapter implements EmailPort {
  readonly sent: Array<Parameters<EmailPort['send']>[0]> = [];
  async send(m: Parameters<EmailPort['send']>[0]): Promise<void> {
    this.sent.push(m);
  }
  async health(): Promise<PortHealth> {
    return { port: 'email', adapter: 'memory', status: 'development' };
  }
}
