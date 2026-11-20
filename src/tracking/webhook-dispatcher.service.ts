import { Injectable, Logger } from '@nestjs/common';
import { WebhookDeliveryStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { signWebhookPayload, validateWebhookUrl } from './geofence.geometry';

export interface DispatchWebhookInput {
  readonly eventId: string;
  readonly webhookUrl: string;
  readonly webhookSecret?: string | null;
  readonly eventType: 'ENTER' | 'EXIT' | 'DWELL';
  readonly payload: Record<string, unknown>;
}

const REQUEST_TIMEOUT_MS = 5_000;
const RETRY_DELAYS_MS = [500, 1500];

@Injectable()
export class WebhookDispatcherService {
  private readonly logger = new Logger(WebhookDispatcherService.name);

  constructor(private readonly prisma: PrismaService) {}

  dispatchAsync(input: DispatchWebhookInput): void {
    void this.dispatch(input).catch((err) => {
      this.logger.warn(
        `Webhook dispatch crashed for event ${input.eventId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  async dispatch(input: DispatchWebhookInput): Promise<{
    status: WebhookDeliveryStatus;
    httpStatus: number | null;
    attempts: number;
    error: string | null;
  }> {
    let targetUrl: URL;
    try {
      targetUrl = validateWebhookUrl(input.webhookUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.persistDelivery(input.eventId, {
        status: WebhookDeliveryStatus.FAILED,
        httpStatus: null,
        attempts: 0,
        error: msg,
      });
      return {
        status: WebhookDeliveryStatus.FAILED,
        httpStatus: null,
        attempts: 0,
        error: msg,
      };
    }

    const rawBody = JSON.stringify(input.payload);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-OAM-Event': `geofence.${input.eventType.toLowerCase()}`,
      'X-OAM-Delivery': input.eventId,
    };
    if (input.webhookSecret) {
      headers['X-OAM-Signature'] = signWebhookPayload(
        input.webhookSecret,
        rawBody,
      );
    }

    let lastHttpStatus: number | null = null;
    let lastError: string | null = null;
    let attempts = 0;

    for (let i = 0; i <= RETRY_DELAYS_MS.length; i++) {
      attempts = i + 1;
      try {
        const res = await fetch(targetUrl.toString(), {
          method: 'POST',
          headers,
          body: rawBody,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        lastHttpStatus = res.status;
        if (res.ok) {
          await this.persistDelivery(input.eventId, {
            status: WebhookDeliveryStatus.DELIVERED,
            httpStatus: res.status,
            attempts,
            error: null,
          });
          return {
            status: WebhookDeliveryStatus.DELIVERED,
            httpStatus: res.status,
            attempts,
            error: null,
          };
        }
        lastError = `HTTP ${res.status}`;
        if (res.status < 500 && res.status !== 429) {
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }

      if (i < RETRY_DELAYS_MS.length) {
        await sleep(RETRY_DELAYS_MS[i]);
      }
    }

    await this.persistDelivery(input.eventId, {
      status: WebhookDeliveryStatus.FAILED,
      httpStatus: lastHttpStatus,
      attempts,
      error: lastError,
    });
    return {
      status: WebhookDeliveryStatus.FAILED,
      httpStatus: lastHttpStatus,
      attempts,
      error: lastError,
    };
  }

  private async persistDelivery(
    eventId: string,
    result: {
      status: WebhookDeliveryStatus;
      httpStatus: number | null;
      attempts: number;
      error: string | null;
    },
  ): Promise<void> {
    await this.prisma.geofenceEvent
      .update({
        where: { id: eventId },
        data: {
          webhookStatus: result.status,
          webhookHttpStatus: result.httpStatus,
          webhookAttempts: result.attempts,
          webhookError: result.error,
        },
      })
      .catch(() => {});
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
