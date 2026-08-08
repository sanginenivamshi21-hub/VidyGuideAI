import { Controller, Get } from '@nestjs/common';
import { ProviderFactory } from './ai/providers/provider-factory';

@Controller()
export class AppController {
    constructor(private readonly providerFactory: ProviderFactory) {}

    @Get()
    getRoot() {
        return {
            status: 'ok',
            service: 'VidyGuideAI API',
        };
    }

    @Get('health')
    getHealth() {
        return {
            status: 'healthy',
            uptime: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            providers: this.providerFactory.getHealthSummary(),
        };
    }

    @Get('health/providers')
    getProviderHealth() {
        return {
            providers: this.providerFactory.getHealthSummary(),
        };
    }
}
