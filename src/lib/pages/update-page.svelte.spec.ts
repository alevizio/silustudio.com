import { page, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import UpdatePage from './update-page.svelte';

const URL = 'https://script.google.com/macros/s/test/exec';

/** The sheet's script, answering each request with the next of these bodies (the last one repeats). */
const script = (...bodies: unknown[]) => {
	const answers = [...bodies];
	const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => {
		const body = answers.length > 1 ? answers.shift() : answers[0];
		return new Response(JSON.stringify(body));
	});
	vi.stubGlobal('fetch', fetch);
	return fetch;
};

const sentActions = (fetch: ReturnType<typeof script>) =>
	fetch.mock.calls.map(([, init]) => JSON.parse(String(init.body)).action);

const publishing = {
	ok: true,
	phase: 'deploying',
	state: 'Publicando: la web se actualiza en unos 20 minutos.',
	when: '30/11/2026 14:05',
	changed: 'Nuevas: Marea.',
	problems: ['Fila 12 (ola): falta el enlace a la carpeta de sus fotos.']
};

const publish = async () => {
	await userEvent.click(page.getByRole('button', { name: 'Actualizar la web' }));
};

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('update-page.svelte', () => {
	it('is one button and nothing to type, hidden from search engines', async () => {
		render(UpdatePage, { url: URL });
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Actualizar la web');
		await expect.element(page.getByRole('button', { name: 'Actualizar la web' })).toBeEnabled();
		expect(page.getByRole('button').elements()).toHaveLength(1);
		expect(document.querySelectorAll('input')).toHaveLength(0);
		expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
			'noindex, nofollow'
		);
	});

	it('publishes, then shows what changed and which rows to fix', async () => {
		const fetch = script(publishing);
		render(UpdatePage, { url: URL });
		await publish();
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Publicando: la web se actualiza en unos 20 minutos.');
		await expect.element(page.getByText('Nuevas: Marea.')).toBeVisible();
		await expect.element(page.getByText(/^Fila 12 \(ola\)/)).toBeVisible();
		expect(JSON.parse(String(fetch.mock.calls[0][1].body))).toEqual({ action: 'publish' });
	});

	it('keeps asking how it goes until the site is published', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const done = { ...publishing, phase: 'done', state: 'Listo: ya está en la web.', problems: [] };
		const fetch = script(publishing, done);
		render(UpdatePage, { url: URL });
		await publish();
		await expect.element(page.getByRole('status')).toHaveTextContent(/^Publicando/);
		await vi.advanceTimersByTimeAsync(15000);
		await expect.element(page.getByRole('status')).toHaveTextContent('Listo: ya está en la web.');
		await expect.element(page.getByRole('link', { name: 'Ver las obras' })).toBeVisible();
		expect(sentActions(fetch)).toEqual(['publish', 'status']);
		// Published: it stops asking.
		await vi.advanceTimersByTimeAsync(60000);
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('says so when the sheet cannot answer, and the button can be pressed again', async () => {
		script({ ok: false, error: 'request' });
		render(UpdatePage, { url: URL });
		await publish();
		await expect.element(page.getByRole('alert')).toHaveTextContent(/^La hoja no contestó/);
		await expect.element(page.getByRole('button', { name: 'Actualizar la web' })).toBeEnabled();
	});

	it('says so when there is no connection', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new TypeError('Failed to fetch');
			})
		);
		render(UpdatePage, { url: URL });
		await publish();
		await expect.element(page.getByRole('alert')).toHaveTextContent(/^No hay conexión con la hoja/);
	});

	it('cannot be pressed twice while the sheet is being read', async () => {
		let reply: (response: Response) => void = () => {};
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise<Response>((resolve) => (reply = resolve)))
		);
		render(UpdatePage, { url: URL });
		await publish();
		await expect.element(page.getByRole('button', { name: 'Publicando…' })).toBeDisabled();
		reply(new Response(JSON.stringify(publishing)));
		await expect.element(page.getByRole('button', { name: 'Actualizar la web' })).toBeEnabled();
	});

	it('publishes at once when the button of the sheet opens it, and only once', async () => {
		const before = window.location.href;
		window.history.replaceState(null, '', '?publicar');
		const fetch = script(publishing);
		render(UpdatePage, { url: URL });
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Publicando: la web se actualiza en unos 20 minutos.');
		expect(sentActions(fetch)[0]).toBe('publish');
		// Reloading the page does not publish again.
		expect(window.location.search).toBe('');
		window.history.replaceState(null, '', before);
	});

	it('waits for the button when it is opened without "publicar"', async () => {
		const fetch = script(publishing);
		render(UpdatePage, { url: URL });
		await expect.element(page.getByRole('button', { name: 'Actualizar la web' })).toBeEnabled();
		expect(fetch).not.toHaveBeenCalled();
	});

	it('says it is not connected yet when the sheet has no address', async () => {
		render(UpdatePage, { url: '' });
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Esta página todavía no está conectada con la hoja. Avisale a Ale.');
		expect(page.getByRole('button').elements()).toHaveLength(0);
	});
});
