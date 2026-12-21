import { afterEach, describe, expect, it, vi } from 'vitest';
import { askPublisher, isUnderway, readAnswer } from './publisher-client.ts';

const URL = 'https://script.google.com/macros/s/test/exec';

const STATUS = {
	ok: true,
	phase: 'deploying',
	state: 'Publicando: la web se actualiza en unos 20 minutos.',
	when: '30/11/2026 14:05',
	changed: 'Nuevas: Marea.',
	problems: ['Fila 12 (marea): falta la carpeta.']
};

const answering = (body: unknown, init?: ResponseInit) =>
	vi.fn(async () => new Response(JSON.stringify(body), init));

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('publisher-client', () => {
	it('sends only the action, as plain text, so no permission is asked first', async () => {
		const fetch = answering(STATUS);
		vi.stubGlobal('fetch', fetch);
		await askPublisher(URL, 'publish');
		expect(fetch).toHaveBeenCalledWith(URL, { method: 'POST', body: '{"action":"publish"}' });
	});

	it('reads the tab "Publicar" from the answer', async () => {
		vi.stubGlobal('fetch', answering(STATUS));
		expect(await askPublisher(URL, 'status')).toEqual({
			ok: true,
			status: {
				phase: 'deploying',
				state: STATUS.state,
				when: STATUS.when,
				changed: STATUS.changed,
				problems: STATUS.problems
			}
		});
	});

	it('takes any answer it does not expect as a script that cannot answer', async () => {
		vi.stubGlobal('fetch', answering({ ok: false, error: 'request' }));
		expect(await askPublisher(URL, 'publish')).toEqual({ ok: false, problem: 'unavailable' });
		vi.stubGlobal('fetch', answering(STATUS, { status: 500 }));
		expect(await askPublisher(URL, 'publish')).toEqual({ ok: false, problem: 'unavailable' });
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('<html>Error</html>'))
		);
		expect(await askPublisher(URL, 'publish')).toEqual({ ok: false, problem: 'unavailable' });
	});

	it('says so when there is no connection', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new TypeError('Failed to fetch');
			})
		);
		expect(await askPublisher(URL, 'status')).toEqual({ ok: false, problem: 'offline' });
	});

	it('keeps only what it expects from an answer', () => {
		expect(readAnswer(null)).toEqual({ ok: false, problem: 'unavailable' });
		expect(readAnswer('texto')).toEqual({ ok: false, problem: 'unavailable' });
		expect(readAnswer({ ok: true, phase: 'flying', state: 3, problems: ['uno', 2] })).toEqual({
			ok: true,
			status: { phase: 'idle', state: '', when: '', changed: '', problems: ['uno'] }
		});
	});

	it('keeps asking while the sheet reads or the site publishes, and stops after', () => {
		expect(isUnderway('working')).toBe(true);
		expect(isUnderway('deploying')).toBe(true);
		for (const phase of ['idle', 'done', 'unchanged', 'failed', 'slow'] as const) {
			expect(isUnderway(phase)).toBe(false);
		}
	});
});
