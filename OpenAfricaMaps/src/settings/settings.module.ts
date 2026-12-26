import { Global, Module } from '@nestjs/common';
import { SettingsService } from './settings.service';

/** Loaded by the API, the worker and the `oam` command. */
@Global()
@Module({ providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
