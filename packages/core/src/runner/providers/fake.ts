import type { CompletionRequest, CompletionResponse, Provider } from './types.js';

export type FakeResponder = (
  request: CompletionRequest,
  callIndex: number,
) => string | Promise<string>;

export interface FakeProvider extends Provider {
  /** Every request seen so far, in order. */
  readonly calls: CompletionRequest[];
}

/**
 * A provider for tests and offline demos. Give it a function from request to
 * response text. Throw inside the responder to simulate failures.
 */
export function fakeProvider(respond: FakeResponder, name = 'fake'): FakeProvider {
  const calls: CompletionRequest[] = [];
  return {
    name,
    calls,
    async complete(request: CompletionRequest): Promise<CompletionResponse> {
      calls.push(request);
      const text = await respond(request, calls.length - 1);
      return { text };
    },
  };
}
