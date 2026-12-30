import type { SSEEventPayload } from '../../shared/types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let msg = `Erro HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string; detail?: string; errorId?: string };
      if (data.error) msg = data.error;
      if (data.detail) msg += ` — detalhe técnico: ${data.detail}`;
      if (data.errorId) msg += ` (referência: ${data.errorId})`;
    } catch {
      // keep default
    }
    throw new ApiError(msg, res.status);
  }

  return (await res.json()) as T;
}

export async function streamChatMessage(params: {
  conversationId?: string;
  message: string;
  sourceMode?: 'text' | 'voice';
  signal?: AbortSignal;
  onEvent: (event: SSEEventPayload) => void;
}): Promise<void> {
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      conversationId: params.conversationId,
      message: params.message,
      sourceMode: params.sourceMode || 'text',
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    let msg = `Erro ao iniciar stream (HTTP ${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventType = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      try {
        const data = JSON.parse(dataStr) as Record<string, unknown>;
        params.onEvent({
          type: eventType as SSEEventPayload['type'],
          data,
        });
      } catch {
        // Ignore invalid chunk
      }
    }
  }
}
