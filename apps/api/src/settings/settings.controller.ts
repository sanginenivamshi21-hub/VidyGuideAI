import { Controller, Get, Put, Body, UseGuards, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SettingsService } from './settings.service';

const ALLOWED_SETTINGS_KEYS = [
    'theme',
    'language',
    'accentColor',
    'speechRate',
    'speechPitch',
    'voiceName',
    'model',
    'temperature',
    'maxTokens',
    'autoSpeak',
    'autoTranslate',
    'notifications',
    'animations',
    'sidebarCollapsed',
    'defaultResumeStyle',
    'chatHistory',
] as const;

@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
    constructor(private readonly settingsService: SettingsService) {}

    @Get()
    async getSettings(@Req() req: any) {
        return this.settingsService.getSettings(req.user.userId);
    }

    @Put()
    async updateSettings(@Req() req: any, @Body() body: any) {
        const sanitized: Record<string, unknown> = {};
        for (const key of ALLOWED_SETTINGS_KEYS) {
            if (body && typeof body === 'object' && key in body) {
                sanitized[key] = body[key];
            }
        }
        return this.settingsService.updateSettings(req.user.userId, sanitized);
    }
}
