import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { LISTED_WORKS, ORDERED_WORKS } from '#lib/content/images.ts';
import { WORKS } from '#lib/content/works.ts';
import WorksPage from './works-page.svelte';

describe('works-page.svelte', () => {
	it('hangs every work on one wall under the page title, the catalog ones last', async () => {
		render(WorksPage, { lang: 'es' });
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Obras');
		const wall = page.getByRole('list', { name: 'Obras' });
		const items = wall.getByRole('listitem').elements();
		expect(items).toHaveLength(ORDERED_WORKS.length);
		expect(items.at(-1)?.id).toBe(LISTED_WORKS.at(-1)?.slug);
		// No separate list or heading for the catalog works any more.
		expect(page.getByRole('list', { name: 'Catálogo' }).elements()).toHaveLength(0);
		expect(page.getByText(/obras más del catálogo/).elements()).toHaveLength(0);
	});

	it('hangs the photos of the room and details two to a row', async () => {
		const { container } = render(WorksPage, { lang: 'es' });
		await expect
			.element(page.getByRole('heading', { name: 'En sala y en detalle' }))
			.toBeInTheDocument();
		const grid = container.querySelector('section[aria-labelledby="works-details"] > div');
		expect(grid?.classList.contains('sm:grid-cols-2')).toBe(true);
	});

	it('shows every work exactly once', async () => {
		const { container } = render(WorksPage, { lang: 'es' });
		await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible();
		const links = [...container.querySelectorAll('ul[aria-label] a')].map((link) =>
			link.getAttribute('href')
		);
		expect(links).toHaveLength(WORKS.length);
		expect(new Set(links).size).toBe(WORKS.length);
	});

	it('offers the catalog PDF and two ways to ask about a work, in English', async () => {
		render(WorksPage, { lang: 'en' });
		await expect
			.element(page.getByRole('link', { name: 'Download the catalog (PDF)' }))
			.toHaveAttribute('href', expect.stringMatching(/\/silu-catalog\.pdf$/));
		await expect
			.element(page.getByRole('link', { name: 'Message on WhatsApp' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('link', { name: 'Send an email' }))
			.toHaveAttribute('href', 'mailto:info@silustudio.com');
	});

	it('shows works in the homes of the people who bought them', async () => {
		render(WorksPage, { lang: 'en' });
		const section = page.getByRole('region', { name: 'In homes' });
		await expect.element(section).toBeInTheDocument();
		expect(section.getByRole('img').elements()).toHaveLength(10);
		await expect
			.element(page.getByRole('img', { name: 'A round blue work above a sofa.' }))
			.toBeInTheDocument();
	});

	it('offers the catalog to download at the top of the page, in the language of the page', async () => {
		const { container } = render(WorksPage, { lang: 'es' });
		const spanish = page.getByRole('link', { name: 'Descargar el catálogo (PDF)' });
		await expect
			.element(spanish)
			.toHaveAttribute('href', expect.stringMatching(/\/catalogo-silu\.pdf$/));
		// It saves the file instead of opening it, and it comes before the wall of works.
		await expect.element(spanish).toHaveAttribute('download', '');
		expect(container.querySelector('header')?.contains(spanish.element())).toBe(true);
		expect(container.querySelectorAll('a[href$=".pdf"]')).toHaveLength(1);
		render(WorksPage, { lang: 'en' });
		await expect
			.element(page.getByRole('link', { name: 'Download the catalog (PDF)' }))
			.toHaveAttribute('href', expect.stringMatching(/\/silu-catalog\.pdf$/));
	});
});
