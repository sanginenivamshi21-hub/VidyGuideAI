import { Injectable, Logger } from '@nestjs/common';
import type { AiProvider, AiProviderConfig, ChatMessage } from './ai-provider.interface';
import { withIdleTimeout } from './stream-guard';

const GEMINI_CALL_TIMEOUT_MS = 60_000;

@Injectable()
export class GeminiProvider implements AiProvider {
  private readonly logger = new Logger(GeminiProvider.name);
  readonly name = 'gemini';
  readonly priority = 2;
  private apiKey = '';
  readonly config: AiProviderConfig;

  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY || '';
    this.config = {
      name: 'gemini',
      apiKey: this.apiKey,
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      priority: 2,
    };
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  private buildUrl(): string {
    return `https://generativelanguage.googleapis.com/v1beta/models/${this.config.model}:generateContent?key=${this.apiKey}`;
  }

  private buildStreamUrl(): string {
    return `https://generativelanguage.googleapis.com/v1beta/models/${this.config.model}:streamGenerateContent?alt=sse&key=${this.apiKey}`;
  }

  private buildContents(systemPrompt: string, userPrompt: string, historyMessages: ChatMessage[] = []) {
    const contents: any[] = historyMessages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    contents.push({
      role: 'user',
      parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
    });
    return contents;
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    abortRef?: { controller: AbortController | null },
  ): Promise<Response> {
    const controller = new AbortController();
    if (abortRef) abortRef.controller = controller;
    const timer = setTimeout(() => controller.abort(), GEMINI_CALL_TIMEOUT_MS);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw Object.assign(new Error('Gemini call exceeded 60s'), { code: 'TIMEOUT' });
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async generateText(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.4,
    historyMessages: ChatMessage[] = [],
    maxTokens = 2048,
  ): Promise<string> {
    const url = this.buildUrl();

    const response = await this.fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: this.buildContents(systemPrompt, userPrompt, historyMessages),
        generationConfig: { temperature, maxOutputTokens: maxTokens },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini API error: ${response.status} ${err}`);
    }

    const data: any = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }

  async generateTextStream(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.7,
    historyMessages: ChatMessage[] = [],
    maxTokens = 2048,
  ): Promise<ReadableStream> {
    const url = this.buildStreamUrl();
    const abortRef: { controller: AbortController | null } = { controller: null };

    const response = await this.fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: this.buildContents(systemPrompt, userPrompt, historyMessages),
          generationConfig: { temperature, maxOutputTokens: maxTokens },
        }),
      },
      abortRef,
    );

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini stream error: ${response.status} ${err}`);
    }

    const encoder = new TextEncoder();
    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    return new ReadableStream({
      async start(controller) {
        try {
          let buffer = '';
          while (true) {
            const { done, value } = await withIdleTimeout(
              reader.read(),
              () => abortRef.controller?.abort(),
            );
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const json = JSON.parse(line.slice(6));
                  const text = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
                  if (text) controller.enqueue(encoder.encode(text));
                } catch { /* skip malformed */ }
              }
            }
          }
          controller.close();
        } catch (err: any) {
          if (err?.code === 'TIMEOUT') {
            this.logger.warn('[gemini] stream idle timeout');
          }
          controller.error(err instanceof Error ? err : new Error(String(err)));
        }
      },
    });
  }

  async generateStructuredJson<T>(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.1,
    maxTokens = 4096,
  ): Promise<T> {
    const url = this.buildUrl();

    const response = await this.fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: this.buildContents(systemPrompt, userPrompt),
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Gemini JSON error: ${response.status} ${err}`);
    }

    const data: any = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const cleaned = text.replace(/```json\s*|\s*```/g, '');
    return JSON.parse(cleaned) as T;
  }
}
