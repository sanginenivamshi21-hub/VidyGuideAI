import { ProviderHealth, COOLDOWN_DURATIONS, DISABLED_RECOVERY_MS } from './provider-health';

describe('ProviderHealth', () => {
    let health: ProviderHealth;

    beforeEach(() => {
        health = new ProviderHealth();
        health.register('mock');
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('registers providers as healthy', () => {
        expect(health.isHealthy('mock')).toBe(true);
    });

    it('enters cooldown on rate limiting and recovers after the cooldown window', () => {
        jest.useFakeTimers();
        health.recordFailure('mock', 'RATE_LIMITED', '429 rate limit');
        expect(health.isHealthy('mock')).toBe(false);
        expect(health.getCooldownReason('mock')).toBe('RATE_LIMITED');
        jest.advanceTimersByTime(COOLDOWN_DURATIONS.RATE_LIMITED + 1000);
        expect(health.isHealthy('mock')).toBe(true);
    });

    it('enters short cooldown for REQUEST_TOO_LARGE', () => {
        jest.useFakeTimers();
        health.recordFailure('mock', 'REQUEST_TOO_LARGE', '413 too large');
        expect(health.isHealthy('mock')).toBe(false);
        jest.advanceTimersByTime(COOLDOWN_DURATIONS.REQUEST_TOO_LARGE + 1000);
        expect(health.isHealthy('mock')).toBe(true);
    });

    it('disables on INVALID_KEY and auto-recovers after the recovery window', () => {
        jest.useFakeTimers();
        health.recordFailure('mock', 'INVALID_KEY', '401 bad key');
        expect(health.isHealthy('mock')).toBe(false);
        expect(health.getStatus('mock')).toContain('disabled');
        jest.advanceTimersByTime(DISABLED_RECOVERY_MS + 1000);
        expect(health.isHealthy('mock')).toBe(true);
    });

    it('disables on MODEL_NOT_FOUND and auto-recovers', () => {
        jest.useFakeTimers();
        health.recordFailure('mock', 'MODEL_NOT_FOUND', '404 model not found');
        expect(health.isHealthy('mock')).toBe(false);
        jest.advanceTimersByTime(DISABLED_RECOVERY_MS + 1000);
        expect(health.isHealthy('mock')).toBe(true);
    });

    it('a success clears cooldown and disabled state immediately', () => {
        health.recordFailure('mock', 'INVALID_KEY', '401 bad key');
        expect(health.isHealthy('mock')).toBe(false);
        health.recordSuccess('mock', 500);
        expect(health.isHealthy('mock')).toBe(true);
        expect(health.getStatus('mock')).toContain('healthy');
    });

    it('tracks success and latency stats', () => {
        health.recordSuccess('mock', 100);
        health.recordSuccess('mock', 300);
        const [summary] = health.getSummary();
        expect(summary.successCount).toBe(2);
        expect(summary.avgLatencyMs).toBe(200);
        expect(summary.healthy).toBe(true);
    });

    it('unregistered providers are unhealthy', () => {
        expect(health.isHealthy('nope')).toBe(false);
    });
});
