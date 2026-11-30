import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { PublishStatus as Status } from '#lib/content/publisher-client.ts';
import PublishStatus from './publish-status.svelte';

const status = (fields: Partial<Status>): Status => ({
	phase: 'deploying',
	state: 'Publicando: la web se actualiza en unos 20 minutos.',
	when: '30/11/2026 14:05',
	changed: '',
	problems: [],
	...fields
});

describe('publish-status.svelte', () => {
	it('says how the publication goes, and when', async () => {
		render(PublishStatus, { status: status({}) });
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Publicando: la web se actualiza en unos 20 minutos.');
		await expect.element(page.getByText('Última vez · 30/11/2026 14:05')).toBeVisible();
	});

	it('lists what changed and each row to fix', async () => {
		render(PublishStatus, {
			status: status({
				changed: 'Nuevas: Marea.',
				problems: ['Fila 12 (marea): falta la carpeta.', 'Fila 14 (ola): falta el título.']
			})
		});
		await expect.element(page.getByRole('heading', { name: 'Qué cambió' })).toBeVisible();
		await expect.element(page.getByText('Nuevas: Marea.')).toBeVisible();
		await expect.element(page.getByRole('heading', { name: 'Para revisar' })).toBeVisible();
		expect(page.getByRole('listitem').elements()).toHaveLength(2);
	});

	it('leaves out what the sheet does not say', async () => {
		render(PublishStatus, { status: status({ phase: 'idle', state: '', when: '' }) });
		await expect
			.element(page.getByRole('status'))
			.toHaveTextContent('Todavía no se publicó nada desde la hoja.');
		expect(page.getByRole('heading').elements()).toHaveLength(0);
		expect(page.getByText(/^Última vez/).elements()).toHaveLength(0);
	});

	it('links to the works once they are on the site', async () => {
		render(PublishStatus, {
			status: status({ phase: 'done', state: 'Listo: ya está en la web.' })
		});
		await expect
			.element(page.getByRole('link', { name: 'Ver las obras' }))
			.toHaveAttribute('href', expect.stringMatching(/\/obras\/$/));
	});

	it('links nowhere while the site is still publishing', async () => {
		render(PublishStatus, { status: status({}) });
		await expect.element(page.getByRole('status')).toBeVisible();
		expect(page.getByRole('link').elements()).toHaveLength(0);
	});
});
