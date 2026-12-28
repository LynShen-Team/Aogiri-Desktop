import { afterEach, describe, expect, it, vi } from 'vitest';
import { auth } from './auth.svelte';
import { protoOf, requestBody, streamRound, usesAdaptiveThinking, withToolRound, wireMessage, type Round } from './protocol';

const base = { model: 'claude-opus-4-6', system: 'sys', input: [{ role: 'user', content: 'hi' }], effort: 'high', tools: true, answerOnly: false };

function sseResponse(frames: unknown[], headers: Record<string, string> = {}): Response {
	const payload = frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join('') + 'data: [DONE]\n\n';
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode(payload));
			controller.close();
		}
	});
	return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream', ...headers } });
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('protoOf', () => {
	it('picks each family its own protocol', () => {
		expect(protoOf('claude-opus-5-5')).toBe('messages');
		expect(protoOf('gpt-6.1-sol')).toBe('responses');
		expect(protoOf('o3')).toBe('responses');
		expect(protoOf('deepseek-v4.1-flash')).toBe('chat');
		expect(protoOf('gptoss')).toBe('chat');
	});
});

describe('usesAdaptiveThinking', () => {
	it('enables adaptive thinking on Claude 4.6+, 5.x+, fable, and mythos only', () => {
		for (const m of [
			'claude-opus-4-6',
			'claude-sonnet-4-6',
			'claude-sonnet-4.6',
			'claude-opus-4-7',
			'claude-opus-4-8',
			'claude-opus-5',
			'claude-opus-5-5',
			'claude-sonnet-5-5',
			'claude-fable-5-1',
			'claude-fable-5',
			'claude-mythos-preview',
			'claude-opus-4-6[1m]'
		])
			expect(usesAdaptiveThinking(m), m).toBe(true);

		for (const m of [
			'claude-sonnet-4-5-20250929',
			'claude-opus-4-5',
			'claude-haiku-4-5-20251001',
			'claude-sonnet-4-20250514',
			'claude-opus-4-1-20250805',
			'claude-3-7-sonnet-20250219'
		])
			expect(usesAdaptiveThinking(m), m).toBe(false);
	});
});

describe('requestBody', () => {
	it('keeps the tools but forbids calls once answers are due', () => {
		expect(requestBody('messages', { ...base, answerOnly: true })).toMatchObject({
			tool_choice: { type: 'none' },
			system: [{ type: 'text', text: 'sys', cache_control: { type: 'ephemeral' } }],
			thinking: { type: 'adaptive' },
			output_config: { effort: 'high' }
		});
		expect(requestBody('responses', { ...base, model: 'gpt-5.6', answerOnly: true, sessionId: 'conv-123' })).toMatchObject({
			tool_choice: 'none',
			instructions: 'sys',
			prompt_cache_key: 'conv-123',
			reasoning: { effort: 'high' },
			include: ['reasoning.encrypted_content']
		});
		const chat = requestBody('chat', { ...base, model: 'deepseek-v4', answerOnly: true }) as {
			tool_choice: string;
			tools: unknown[];
			messages: { role: string }[];
		};
		expect(chat.tool_choice).toBe('none');
		expect(chat.tools).toHaveLength(2);
		expect(chat.messages[0]).toEqual({ role: 'system', content: 'sys' });
	});

	it('falls back to budget_tokens thinking on Claude 4.5 and avoids output_config', () => {
		const body = requestBody('messages', { ...base, model: 'claude-sonnet-4-5-20250929', effort: 'high' });
		expect(body).toMatchObject({
			thinking: { type: 'enabled', budget_tokens: 16_000 },
			system: [{ type: 'text', text: 'sys', cache_control: { type: 'ephemeral' } }]
		});
		expect(body).not.toHaveProperty('output_config');
	});

	it('omits thinking and output_config when effort is none or empty', () => {
		for (const effort of ['', 'none']) {
			const body = requestBody('messages', { ...base, effort });
			expect(body).not.toHaveProperty('thinking');
			expect(body).not.toHaveProperty('output_config');
		}
	});

	it('sends no tools when search is off', () => {
		for (const p of ['messages', 'responses', 'chat'] as const)
			expect(requestBody(p, { ...base, tools: false, answerOnly: true })).not.toHaveProperty('tools');
	});
});

describe('streamRound', () => {
	it('preserves streamed tool arguments when response.output_item.done carries empty arguments', async () => {
		vi.spyOn(auth, 'token').mockResolvedValue('tok-test');
		const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
			sseResponse(
				[
					{ type: 'response.output_item.added', output_index: 0, item: { type: 'function_call', call_id: 'call_1', name: 'web_search', arguments: '' } },
					{ type: 'response.function_call_arguments.delta', output_index: 0, delta: '{"query":' },
					{ type: 'response.function_call_arguments.delta', output_index: 0, delta: '"lynshen"}' },
					{ type: 'response.output_item.done', output_index: 0, item: { type: 'function_call', call_id: 'call_1', name: 'web_search', arguments: '' } }
				],
				{ 'X-Request-Id': 'req-1' }
			)
		);

		const round = await streamRound('responses', { model: 'gpt-5.6' }, new AbortController().signal, { onReasoning: () => {}, onContent: () => {} }, 'conv-abc');
		expect(round.toolCalls).toEqual([{ id: 'call_1', name: 'web_search', args: '{"query":"lynshen"}' }]);
		expect(fetchMock).toHaveBeenCalledWith(
			expect.stringContaining('/v1/oauth/chat/llm/responses'),
			expect.objectContaining({
				headers: expect.objectContaining({ Authorization: 'Bearer tok-test', 'session-id': 'conv-abc' })
			})
		);
	});

	it('uses non-empty arguments from response.output_item.done and captures encrypted reasoning items', async () => {
		vi.spyOn(auth, 'token').mockResolvedValue('tok-test');
		vi.spyOn(globalThis, 'fetch').mockResolvedValue(
			sseResponse([
				{
					type: 'response.output_item.done',
					output_index: 0,
					item: { type: 'reasoning', id: 'rs_1', summary: [{ type: 'summary_text', text: 'plan' }], encrypted_content: 'enc-blob-1' }
				},
				{ type: 'response.output_item.added', output_index: 1, item: { type: 'function_call', call_id: 'call_2', name: 'web_fetch', arguments: '' } },
				{
					type: 'response.output_item.done',
					output_index: 1,
					item: { type: 'function_call', call_id: 'call_2', name: 'web_fetch', arguments: '{"url":"https://www.lynshen.org"}' }
				}
			])
		);

		const round = await streamRound('responses', { model: 'gpt-5.6' }, new AbortController().signal, { onReasoning: () => {}, onContent: () => {} });
		expect(round.toolCalls).toEqual([{ id: 'call_2', name: 'web_fetch', args: '{"url":"https://www.lynshen.org"}' }]);
		expect(round.blocks[0]).toEqual({
			type: 'reasoning',
			summary: [{ type: 'summary_text', text: 'plan' }],
			encrypted_content: 'enc-blob-1'
		});
		expect(withToolRound('responses', [], round, [{ id: 'call_2', out: 'ok' }])).toEqual([
			{ type: 'reasoning', summary: [{ type: 'summary_text', text: 'plan' }], encrypted_content: 'enc-blob-1' },
			{ type: 'function_call', call_id: 'call_2', name: 'web_fetch', arguments: '{"url":"https://www.lynshen.org"}' },
			{ type: 'function_call_output', call_id: 'call_2', output: 'ok' }
		]);
	});
});

describe('withToolRound', () => {
	const round: Round = {
		content: 'let me look',
		toolCalls: [{ id: 'c1', name: 'web_search', args: '{"query":"x"}' }],
		blocks: [
			{ type: 'thinking', thinking: 't', signature: 's' },
			{ type: 'text', text: 'let me look' },
			{ type: 'tool_use', id: 'c1', name: 'web_search' }
		],
		usage: null,
		requestId: ''
	};
	const results = [{ id: 'c1', out: 'found' }];
	it('messages: thinking with its signature, the call, then its result', () => {
		const out = withToolRound('messages', [], round, results);
		expect(out).toEqual([
			{
				role: 'assistant',
				content: [
					{ type: 'thinking', thinking: 't', signature: 's' },
					{ type: 'text', text: 'let me look' },
					{ type: 'tool_use', id: 'c1', name: 'web_search', input: { query: 'x' } }
				]
			},
			{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c1', content: 'found' }] }
		]);
	});
	it('responses: function_call items and their outputs by call_id', () => {
		expect(withToolRound('responses', [], round, results)).toEqual([
			{ role: 'assistant', content: 'let me look' },
			{ type: 'function_call', call_id: 'c1', name: 'web_search', arguments: '{"query":"x"}' },
			{ type: 'function_call_output', call_id: 'c1', output: 'found' }
		]);
	});
	it('chat: tool_calls then tool messages', () => {
		expect(withToolRound('chat', [], round, results)).toEqual([
			{ role: 'assistant', content: 'let me look', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'web_search', arguments: '{"query":"x"}' } }] },
			{ role: 'tool', tool_call_id: 'c1', content: 'found' }
		]);
	});
});

describe('wireMessage', () => {
	it('puts images in each protocol shape', () => {
		const url = 'data:image/png;base64,AAA';
		expect(wireMessage('messages', 'user', 'q', [url])).toEqual({
			role: 'user',
			content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAA' } }, { type: 'text', text: 'q' }]
		});
		expect(wireMessage('responses', 'user', 'q', [url])).toEqual({
			role: 'user',
			content: [{ type: 'input_image', image_url: url }, { type: 'input_text', text: 'q' }]
		});
		expect(wireMessage('chat', 'user', 'q', [url])).toEqual({
			role: 'user',
			content: [{ type: 'image_url', image_url: { url } }, { type: 'text', text: 'q' }]
		});
	});
});
