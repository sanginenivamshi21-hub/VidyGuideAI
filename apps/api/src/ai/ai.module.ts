import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { GroqProvider } from './providers/groq.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenRouterProvider } from './providers/openrouter.provider';
import { ProviderFactory } from './providers/provider-factory';
import { ProviderHealth } from './providers/provider-health';
import { ConfigValidator } from './config-validator';

@Module({
  providers: [
    AiService,
    GroqProvider,
    GeminiProvider,
    OpenRouterProvider,
    ProviderHealth,
    ProviderFactory,
    ConfigValidator,
  ],
  exports: [AiService, ProviderFactory],
})
export class AiModule {}
