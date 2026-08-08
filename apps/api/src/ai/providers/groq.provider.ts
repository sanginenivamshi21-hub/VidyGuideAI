import { Injectable, Logger } from '@nestjs/common';
import Groq from 'groq-sdk';
import type { ChatCompletionMessageParam } from 'groq-sdk/resources/chat/completions';
import type { AiProvider, AiProviderConfig, ChatMessage } from './ai-provider.interface';
import { withIdleTimeout } from './stream-guard';

const GROQ_TIMEOUT_MS = 60_000;

@Injectable()
export class GroqProvider implements AiProvider {
  private readonly logger = new Logger(GroqProvider.name);
  readonly name = 'groq';
  readonly priority = 1;
  private client: Groq | null = null;
  readonly config: AiProviderConfig;

  constructor() {
    const apiKey = process.env.GROQ_API_KEY || '';
    this.config = {
      name: 'groq',
      apiKey,
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      priority: 1,
    };
    if (apiKey) {
      this.client = new Groq({ apiKey, timeout: GROQ_TIMEOUT_MS });
    }
  }

  isAvailable(): boolean {
    return this.client !== null;
  }

  async generateText(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.4,
    historyMessages: ChatMessage[] = [],
    maxTokens = 2048,
  ): Promise<string> {
    if (!this.client) throw new Error('Groq not configured');
    const history = historyMessages.map((h) => ({
      role: h.role,
      content: h.content,
    })) as ChatCompletionMessageParam[];

    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: userPrompt },
      ],
      temperature,
      max_tokens: maxTokens,
    });
    return response.choices[0]?.message?.content || '';
  }

  async generateTextStream(
    systemPrompt: string,
    userPrompt: string,
    temperature = 0.7,
    historyMessages: ChatMessage[] = [],
    maxTokens = 2048,
  ): Promise<ReadableStream> {
    if (!this.client) throw new Error('Groq not configured');
    const history = historyMessages.map((h) => ({
      role: h.role,
      content: h.content,
    })) as ChatCompletionMessageParam[];

    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content: userPrompt },
      ],
      temperature,
      max_tokens: maxTokens,
      stream: true,
    });

    const encoder = new TextEncoder();
    return new ReadableStream({
      async start(controller) {
        const iterator = response[Symbol.asyncIterator]();
        try {
          while (true) {
            const chunk = await withIdleTimeout(
              iterator.next(),
              () => response.controller.abort(),
            );
            if (chunk.done) break;
            const content = chunk.value.choices?.[0]?.delta?.content || '';
            if (content) controller.enqueue(encoder.encode(content));
          }
          controller.close();
        } catch (err: any) {
          if (err?.code === 'TIMEOUT') {
            this.logger.warn('[groq] stream idle timeout');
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
    if (!this.client) throw new Error('Groq not configured');

    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages: [
        { role: 'system', content: systemPrompt + '\nEnsure output is strictly JSON.' },
        { role: 'user', content: userPrompt },
      ],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
    });

    const rawContent = response.choices[0]?.message?.content || '{}';
    return JSON.parse(rawContent) as T;
  }
}
