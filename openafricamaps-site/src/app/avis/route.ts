import { keepFeedback, readFeedback } from '@/avis';

const HEAVIEST = 12_000;
const PER_MINUTE = 20;
let minute = 0;
let received = 0;

const answer = (status: number) => new Response(null, { status });

/** Receives the feedback form of the home page. */
export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get('origin');
  if (!origin || URL.parse(origin)?.host !== request.headers.get('host')) return answer(403);
  const weight = Number(request.headers.get('content-length'));
  if (!weight || weight > HEAVIEST) return answer(413);

  const sent = await request.json().catch(() => null);
  // Hidden from people: only a robot fills it. It is told that all went well.
  if (sent?.website) return answer(204);
  const feedback = readFeedback(sent);
  if (!feedback) return answer(400);

  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) [minute, received] = [now, 0];
  if (++received > PER_MINUTE) return answer(429);
  try {
    await keepFeedback(feedback);
    return answer(204);
  } catch (error) {
    console.error('Feedback not kept:', error);
    return answer(500);
  }
}
