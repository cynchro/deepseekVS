import * as https from 'https';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const CONFIG_FILE = path.join(os.homedir(), '.config', 'deep', 'config.json');
const API_HOST = 'api.deepseek.com';
const API_PATH = '/chat/completions';

export type Message = { role: 'user' | 'assistant' | 'system'; content: string };

export function loadApiKey(): string | null {
  // 1. env var (set por el CLI al exportar a .bashrc)
  if (process.env['DEEPSEEK_API_KEY']) return process.env['DEEPSEEK_API_KEY'];
  // 2. config file del CLI
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    return cfg.api_key ?? null;
  } catch {
    return null;
  }
}

export function streamChat(
  messages: Message[],
  model: string,
  apiKey: string,
  onToken: (token: string) => void,
  onDone: () => void,
  onError: (err: string) => void
): () => void {
  const body = JSON.stringify({ model, messages, stream: true, max_tokens: 4096 });

  const req = https.request(
    {
      hostname: API_HOST,
      path: API_PATH,
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    },
    (res) => {
      if (res.statusCode && res.statusCode >= 400) {
        let raw = '';
        res.on('data', (c: Buffer) => (raw += c.toString()));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            onError(parsed?.error?.message ?? `HTTP ${res.statusCode}`);
          } catch {
            onError(`HTTP ${res.statusCode}`);
          }
        });
        return;
      }

      let buf = '';
      res.on('data', (chunk: Buffer) => {
        buf += chunk.toString();
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') { onDone(); return; }
          try {
            const token = JSON.parse(data)?.choices?.[0]?.delta?.content;
            if (token) onToken(token);
          } catch { /* partial chunk */ }
        }
      });
      res.on('end', onDone);
      res.on('error', (e: Error) => onError(e.message));
    }
  );

  req.on('error', (e: Error) => onError(e.message));
  req.write(body);
  req.end();

  return () => req.destroy();
}
