import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('renders counters, histograms and process gauges in Prometheus 0.0.4 format', () => {
    const svc = new MetricsService();
    svc.recordRequest('get', '/v1/geocode', 200, 0.032);
    svc.recordRequest('get', '/v1/geocode', 200, 0.12);
    svc.recordRequest('post', '/v1/places/along-route', 400, 0.004);

    const out = svc.renderPrometheus();
    expect(out).toContain(
      'oam_http_requests_total{method="GET",route="/v1/geocode",status="200"} 2',
    );
    expect(out).toContain(
      'oam_http_requests_total{method="POST",route="/v1/places/along-route",status="400"} 1',
    );
    expect(out).toContain(
      'oam_http_request_duration_seconds_bucket{method="GET",route="/v1/geocode",le="0.05"} 1',
    );
    expect(out).toContain(
      'oam_http_request_duration_seconds_bucket{method="GET",route="/v1/geocode",le="+Inf"} 2',
    );
    expect(out).toContain('oam_process_uptime_seconds ');
    expect(out).toContain('oam_process_memory_rss_bytes ');
  });

  it('caps tracked route cardinality at 200 routes', () => {
    const svc = new MetricsService();
    for (let i = 0; i < 210; i++) {
      svc.recordRequest('GET', `/v1/custom-${i}`, 200, 0.01);
    }
    const out = svc.renderPrometheus();
    expect(out).toContain('route="other"');
  });

  it('escapes newlines and carriage returns in Prometheus labels', () => {
    const svc = new MetricsService();
    svc.recordRequest('GET', '/v1/test\nfake_metric 1\r', 404, 0.01);
    const out = svc.renderPrometheus();
    expect(out).toContain('route="/v1/test\\nfake_metric 1"');
    expect(out).not.toContain('\nfake_metric 1');
  });
});
