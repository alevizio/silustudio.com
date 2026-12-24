import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SiteHeader from './site-header.svelte';

describe('site-header.svelte', () => {
	it('shows the home page and the three sections once, in Spanish', async () => {
		render(SiteHeader, { lang: 'es', current: 'works', pathname: '/obras/' });
		const nav = page.getByRole('navigation', { name: 'Principal' });
		await expect.element(nav).toBeVisible();
		const links = nav.getByRole('link').elements();
		expect(links.map((link) => link.textContent?.trim())).toEqual([
			'Inicio',
			'Obras',
			'Estudio',
			'Visitar'
		]);
		await expect
			.element(nav.getByRole('link', { name: 'Obras' }))
			.toHaveAttribute('href', expect.stringMatching(/\/obras\/$/));
		await expect.element(nav.getByRole('link', { name: 'Works' })).not.toBeInTheDocument();
	});

	it('leads the menu with «Inicio», for whoever does not think of the logo (Lucila, 24 Dec 2026)', async () => {
		render(SiteHeader, { lang: 'en', current: 'works', pathname: '/en/works/' });
		const home = page
			.getByRole('navigation', { name: 'Main' })
			.getByRole('link', { name: 'Home', exact: true });
		await expect.element(home).toHaveAttribute('href', expect.stringMatching(/\/en\/$/));
		await expect.element(home).not.toHaveAttribute('aria-current');
	});

	it('marks the page being shown', async () => {
		render(SiteHeader, { lang: 'en', current: 'visit', pathname: '/en/visit/' });
		const nav = page.getByRole('navigation', { name: 'Main' });
		await expect
			.element(nav.getByRole('link', { name: 'Visit' }))
			.toHaveAttribute('aria-current', 'page');
		await expect
			.element(nav.getByRole('link', { name: 'Works' }))
			.not.toHaveAttribute('aria-current');
	});

	it('links the logo to the home page of the current language', async () => {
		render(SiteHeader, { lang: 'en', current: 'works', pathname: '/en/works/' });
		await expect
			.element(page.getByRole('link', { name: 'Silu, home' }))
			.toHaveAttribute('href', expect.stringMatching(/\/en\/$/));
	});
});
