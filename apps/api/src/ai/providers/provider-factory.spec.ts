import { ProviderFactory, AllProvidersFailedError } from './provider-factory';
import { ProviderHealth } from './provider-health';
import type { AiProvider } from './ai-provider.interface';

function makeMockProvider(
    name: string,
    priority: number,
    behavior: {
        text?: (args: any[]) => Promise<string> | never;
        json?: (args: any[]) => Promise<any> | never;
    } = {},
): AiProvider {
    const generateText = behavior.text
        ? behavior.text
        : async () => `${name}-text`;
    const generateStructuredJson = behavior.json
        ? behavior.json
        : async () => ({ source: name });
    return {
        name,
        priority,
        config: { name, apiKey: 'test', model: `${name}-model`, priority },
        isAvailable: () => true,
        generateText: generateText as any,
        generateTextStream: async () => new ReadableStream() as any,
        generateStructuredJson: generateStructuredJson as any,
    } as AiProvider;
}

function failWith(message: string): () => Promise<never> {
    return async () => {
        throw new Error(message);
    };
}

describe('ProviderFactory fallback chain', () => {
    let health: ProviderHealth;

    beforeEach(() => {
        health = new ProviderHealth();
    });

    afterEach(() => {
        jest.useRealTimers();
        delete process.env.AI_PROVIDER_CALL_TIMEOUT_MS;
        delete process.env.AI_PROVIDER_DISABLED_RECOVERY_MS;
    });

    it('uses the primary provider when it succeeds', async () => {
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        const result = await factory.generateTextWithFallback('sys', 'user');
        expect(result).toBe('groq-text');
        expect(health.getStatus('groq')).toContain('healthy');
    });

    it('falls back to the next provider when the primary fails', async () => {
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, { text: failWith('Groq 500 server error') }) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        const result = await factory.generateTextWithFallback('sys', 'user');
        expect(result).toBe('gemini-text');
        expect(health.getCooldownReason('groq')).toBe('SERVER_ERROR');
        expect(health.getStatus('gemini')).toContain('healthy');
    });

    it('falls through multiple providers when several fail', async () => {
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, { text: failWith('Groq 500 server error') }) as any,
            makeMockProvider('gemini', 2, { text: failWith('Gemini 502 gateway') }) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        const result = await factory.generateTextWithFallback('sys', 'user');
        expect(result).toBe('openrouter-text');
        expect(health.getCooldownReason('gemini')).toBe('SERVER_ERROR');
        expect(health.getStatus('openrouter')).toContain('healthy');
    });

    it('throws AllProvidersFailedError when every provider fails', async () => {
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, { text: failWith('Groq 500 server error') }) as any,
            makeMockProvider('gemini', 2, { text: failWith('Gemini 503 overloaded') }) as any,
            makeMockProvider('openrouter', 3, { text: failWith('OpenRouter 429 rate limit') }) as any,
        );
        await expect(factory.generateTextWithFallback('sys', 'user')).rejects.toThrow(
            AllProvidersFailedError,
        );
    });

    it('does not retry terminal errors like INVALID_KEY before falling back', async () => {
        let groqCalls = 0;
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, {
                text: async () => {
                    groqCalls++;
                    throw new Error('Groq 401 Invalid API key');
                },
            }) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        const result = await factory.generateTextWithFallback('sys', 'user');
        expect(result).toBe('gemini-text');
        expect(groqCalls).toBe(1);
        expect(health.getStatus('groq')).toContain('disabled');
    });

    it('classifies 413 as REQUEST_TOO_LARGE (terminal, no retry)', async () => {
        let groqCalls = 0;
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, {
                text: async () => {
                    groqCalls++;
                    throw new Error('Groq 413 Request Entity Too Large');
                },
            }) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        await factory.generateTextWithFallback('sys', 'user');
        expect(groqCalls).toBe(1);
    });

    it('classifies 408 as TIMEOUT, retries once, then falls back', async () => {
        let groqCalls = 0;
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, {
                text: async () => {
                    groqCalls++;
                    throw new Error('Groq 408 Request Timeout');
                },
            }) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        const result = await factory.generateTextWithFallback('sys', 'user');
        expect(result).toBe('gemini-text');
        expect(groqCalls).toBe(2);
        expect(health.getCooldownReason('groq')).toBe('TIMEOUT');
    });

    it('skips providers on cooldown and uses healthy ones', async () => {
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        health.recordFailure('groq', 'RATE_LIMITED', '429');
        health.recordFailure('openrouter', 'RATE_LIMITED', '429');
        const result = await factory.generateTextWithFallback('sys', 'user');
        expect(result).toBe('gemini-text');
    });

    it('recovers a disabled provider after the recovery window and uses it again', async () => {
        process.env.AI_PROVIDER_DISABLED_RECOVERY_MS = '100';
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        health.recordFailure('groq', 'MODEL_NOT_FOUND', '404');
        expect(health.isHealthy('groq')).toBe(false);
        await new Promise((r) => setTimeout(r, 150));
        expect(health.isHealthy('groq')).toBe(true);
        const result = await factory.generateTextWithFallback('sys', 'user');
        expect(result).toBe('groq-text');
    });

    it('structured JSON generation also falls back', async () => {
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, {
                json: failWith('Groq 500 server error'),
            }) as any,
            makeMockProvider('gemini', 2, {
                json: async () => ({ source: 'gemini', atsScore: 85 }),
            }) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        const result = await factory.generateStructuredJsonWithFallback<{
            source: string;
            atsScore?: number;
        }>('sys', 'user');
        expect(result.source).toBe('gemini');
        expect(result.atsScore).toBe(85);
    });

    it('aborts a hung provider call via the call timeout and falls back', async () => {
        jest.useFakeTimers();
        process.env.AI_PROVIDER_CALL_TIMEOUT_MS = '500';
        const factory = new ProviderFactory(
            health,
            makeMockProvider('groq', 1, {
                text: () => new Promise(() => {}),
            }) as any,
            makeMockProvider('gemini', 2) as any,
            makeMockProvider('openrouter', 3) as any,
        );
        const pending = factory.generateTextWithFallback('sys', 'user');
        await jest.advanceTimersByTimeAsync(120_000);
        await expect(pending).resolves.toBe('gemini-text');
        expect(health.getStatus('groq')).toContain('TIMEOUT');
    });
});
