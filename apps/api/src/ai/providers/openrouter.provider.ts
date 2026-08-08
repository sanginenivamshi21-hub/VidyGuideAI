import { Injectable, Logger } from '@nestjs/common';
import type { AiProvider, AiProviderConfig, ChatMessage } from './ai-provider.interface';
import { withIdleTimeout } from './stream-guard';

const OPENROUTER_TIMEOUT_MS = 60_000;

@Injectable()
export class OpenRouterProvider implements AiProvider {
  private readonly logger = new Logger(OpenRouterProvider.name);
  readonly name = 'openrouter';
  readonly priority = 3;
  private apiKey = '';
  readonly config: AiProviderConfig;

  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY || '';
    this.config = {
      name: 'openrouter',
      apiKey: this.apiKey,
      model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
      priority: 3,
    };
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    abortRef?: { controller: AbortController | null },
  ): Promise<Response> {
    const controller = new AbortController();
    if (abortRef) abortRef.controller = controller;
    const timer = setTimeout(() => controller.abort(), OPENROUTER_TIMEOUT_MS);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw Object.assign(new Error('OpenRouter call exceeded 60s'), { code: 'TIMEOUT' });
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
    const response = await this.fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'HTTP-Referer': process.env.APP_URL || 'https://vidyguideai.com',
        'X-Title': 'VidyGuideAI',
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...historyMessages,
          { role: 'user', content: userPrompt },
        ],
        temperature,
        max_tokens: maxTokens,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`OpenRouter error: ${response.status} ${err}`);
    }

    const data: any = await response.json();
    return data.choices?.[0]?.message?.content || '';
  }

  async generateTextStream(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.7,
    historyMessages: ChatMessage[] = [],
    maxTokens = 2048,
  ): Promise<ReadableStream> {
    const url = 'https://openrouter.ai/api/v1/chat/completions';
    const abortRef: { controller: AbortController | null } = { controller: null };
    const response = await this.fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
          'HTTP-Referer': process.env.APP_URL || 'https://vidyguideai.com',
          'X-Title': 'VidyGuideAI',
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...historyMessages,
            { role: 'user', content: userPrompt },
          ],
          temperature,
          max_tokens: maxTokens,
          stream: true,
        }),
      },
      abortRef,
    );

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`OpenRouter stream error: ${response.status} ${err}`);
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
                const payload = line.slice(6).trim();
                if (payload === '[DONE]') continue;
                try {
                  const json = JSON.parse(payload);
                  const content = json.choices?.[0]?.delta?.content || '';
                  if (content) controller.enqueue(encoder.encode(content));
                } catch { /* skip */ }
              }
            }
          }
          controller.close();
        } catch (err: any) {
          if (err?.code === 'TIMEOUT') {
            this.logger.warn('[openrouter] stream idle timeout');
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
    const response = await this.fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'HTTP-Referer': process.env.APP_URL || 'https://vidyguideai.com',
        'X-Title': 'VidyGuideAI',
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          { role: 'system', content: systemPrompt + '\nEnsure output is strictly JSON.' },
          { role: 'user', content: userPrompt },
        ],
        temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`OpenRouter JSON error: ${response.status} ${err}`);
    }

    const data: any = await response.json();
    const raw = data.choices?.[0]?.message?.content || '{}';
    return JSON.parse(raw) as T;
  }
}
