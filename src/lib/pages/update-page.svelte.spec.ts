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

const typeAndPublish = async (password: string) => {
	await userEvent.fill(page.getByLabelText('Contraseña'), password);
	await userEvent.click(page.getByRole('button', { name: 'Actualizar la web' }));
};

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('update-page.svelte', () => {
	it('asks for the password and offers one button, hidden from search engines', async () => {
		render(UpdatePage, { url: URL });
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Actualizar la web');
		const password = page.getByLabelText('Contraseña');
		await expect.element(password).toHaveAttribute('type', 'password');
		await expect.element(password).toHaveAttribute('autocomplete', 'current-password');
		await expect.element(password).toBeRequired();
		await expect.element(page.getByRole('button', { name: 'Actualizar la web' })).toBeEnabled();
		expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
			'noindex, nofollow'
		);
	});

	it('publishes, then shows what changed and which rows to fix', async () => {
		const fetch = script(publishing);
		render(UpdatePage, { url: URL });
		await typeAndPublish('k7mz-q9xd-4hpw-r8tz');
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Publicando: la web se actualiza en unos 20 minutos.');
		await expect.element(page.getByText('Nuevas: Marea.')).toBeVisible();
		await expect.element(page.getByText(/^Fila 12 \(ola\)/)).toBeVisible();
		expect(sentActions(fetch)[0]).toBe('publish');
		expect(JSON.parse(String(fetch.mock.calls[0][1].body)).password).toBe('k7mz-q9xd-4hpw-r8tz');
	});

	it('keeps asking how it goes until the site is published', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const done = { ...publishing, phase: 'done', state: 'Listo: ya está en la web.', problems: [] };
		const fetch = script(publishing, done);
		render(UpdatePage, { url: URL });
		await typeAndPublish('clave');
		await expect.element(page.getByRole('status')).toHaveTextContent(/^Publicando/);
		await vi.advanceTimersByTimeAsync(15000);
		await expect.element(page.getByRole('status')).toHaveTextContent('Listo: ya está en la web.');
		await expect.element(page.getByRole('link', { name: 'Ver las obras' })).toBeVisible();
		expect(sentActions(fetch)).toEqual(['publish', 'status']);
		// Published: it stops asking.
		await vi.advanceTimersByTimeAsync(60000);
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('says so when the password is wrong, next to the field', async () => {
		script({ ok: false, error: 'password' });
		render(UpdatePage, { url: URL });
		await typeAndPublish('mal');
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Esa no es la contraseña de esta página.');
		await expect.element(page.getByLabelText('Contraseña')).toHaveAttribute('aria-invalid', 'true');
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
		await typeAndPublish('clave');
		await expect.element(page.getByRole('alert')).toHaveTextContent(/^No hay conexión con la hoja/);
	});

	it('cannot be pressed twice while the sheet is being read', async () => {
		let reply: (response: Response) => void = () => {};
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise<Response>((resolve) => (reply = resolve)))
		);
		render(UpdatePage, { url: URL });
		await typeAndPublish('clave');
		await expect.element(page.getByRole('button', { name: 'Publicando…' })).toBeDisabled();
		reply(new Response(JSON.stringify(publishing)));
		await expect.element(page.getByRole('button', { name: 'Actualizar la web' })).toBeEnabled();
	});

	it('says it is not connected yet when the sheet has no address', async () => {
		render(UpdatePage, { url: '' });
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Esta página todavía no está conectada con la hoja. Avisale a Ale.');
		expect(page.getByRole('button').elements()).toHaveLength(0);
	});
});
