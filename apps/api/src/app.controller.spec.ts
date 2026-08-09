import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ProviderFactory } from './ai/providers/provider-factory';

describe('AppController', () => {
    let appController: AppController;

    beforeEach(async () => {
        const app: TestingModule = await Test.createTestingModule({
            controllers: [AppController],
            providers: [
                AppService,
                {
                    provide: ProviderFactory,
                    useValue: { getHealthSummary: () => [] },
                },
            ],
        }).compile();

        appController = app.get<AppController>(AppController);
    });

    describe('root', () => {
        it('should return status ok', () => {
            expect(appController.getRoot()).toEqual({
                status: 'ok',
                service: 'VidyGuideAI API',
            });
        });
    });

    describe('health', () => {
        it('should return healthy with provider summary', () => {
            const health = appController.getHealth();
            expect(health.status).toBe('healthy');
            expect(health.providers).toEqual([]);
        });
    });
});
