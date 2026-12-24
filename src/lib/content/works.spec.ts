/*
 * The rules every version of the sheet must keep, checked on the sheet as it is today. The
 * site's deploy runs this file before it builds (.github/workflows/deploy.yml), so a slip that
 * gets past the sheet's own checks stops there and the site stays as it was. Nothing here names
 * a work: the artists change the works all the time, and a rule holds whatever they are.
 */
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG_ORDER } from './catalog-order.ts';
import { SITE } from './site.ts';
import {
	CATALOG_WORKS,
	PDF_WORKS,
	SAMPLE_STATUSES,
	WORKS,
	catalogNumber,
	dimensionsInEnglish,
	findWork
} from './works.ts';
import { SHEET_ROWS } from './works.sheet.ts';

const ASSETS = 'src/lib/assets';
const STATUSES = ['available', 'reserved', 'sold'];
/** The sheet's words for each tag, as the "Estado" column offers them. */
const TAGS: Record<string, string> = {
	Disponible: 'available',
	Reservada: 'reserved',
	Vendida: 'sold'
};

describe('CATALOG_WORKS', () => {
	it("keeps each catalog work's number, in the catalog's order", () => {
		const numbers = CATALOG_WORKS.map((work) => work.n);
		expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
		for (const work of CATALOG_WORKS) expect(CATALOG_ORDER[work.n - 1]).toBe(work.slug);
	});

	it('has a title, technique and size in both languages for every work', () => {
		for (const work of CATALOG_WORKS) {
			expect(work.title.length).toBeGreaterThan(0);
			for (const text of [work.medium.es, work.medium.en, work.dimensions.es, work.dimensions.en]) {
				expect(text.length).toBeGreaterThan(0);
				expect(text.endsWith('.')).toBe(false);
			}
		}
	});
});

describe('WORKS', () => {
	it('holds the catalog first, then the photographed works that are not in it', () => {
		expect(WORKS.slice(0, CATALOG_WORKS.length)).toEqual(CATALOG_WORKS);
		expect(WORKS.length).toBeGreaterThan(0);
	});

	it('gives every work a unique slug that is safe in a URL', () => {
		const slugs = WORKS.map((work) => work.slug);
		expect(new Set(slugs).size).toBe(WORKS.length);
		for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
	});

	it('calls every work by its title or, until it has one, by the number of its folder', () => {
		for (const work of WORKS) {
			if (work.title === undefined) {
				expect(work.slug).toBe(`obra-${catalogNumber(work.ref)}`);
			} else {
				expect(work.title.length).toBeGreaterThan(0);
				expect(work.ref).toBeUndefined();
			}
		}
	});

	it('only uses the four known statuses', () => {
		const unknown = WORKS.filter(
			(work) => work.status !== undefined && !STATUSES.includes(work.status)
		);
		expect(unknown).toEqual([]);
	});
});

describe('SAMPLE_STATUSES', () => {
	it('only ever exists while the site is a preview, so no sample reaches the public site', () => {
		// The day the site launches this list has to be empty: a sample is not a fact.
		if (SITE.launched) expect(SAMPLE_STATUSES).toEqual({});
		else expect(Object.keys(SAMPLE_STATUSES).length).toBeGreaterThan(0);
	});

	it('names real works, and shows both a work for sale and a sold one', () => {
		const samples = Object.entries(SAMPLE_STATUSES);
		expect(samples.filter(([slug, status]) => findWork(slug)?.status === status)).toEqual(samples);
		if (!SITE.launched) {
			expect(Object.values(SAMPLE_STATUSES)).toEqual(expect.arrayContaining(['available', 'sold']));
		}
	});

	it("gives each work the tag of the sheet's Estado column, or a sample while a preview", () => {
		for (const work of WORKS) {
			const row = SHEET_ROWS.find((candidate) => candidate.code === work.slug);
			expect(work.status, work.slug).toBe(TAGS[row?.status ?? ''] ?? SAMPLE_STATUSES[work.slug]);
		}
	});
});

describe('the works and the sheet', () => {
	it('only has the tags of the Estado column, or none', () => {
		for (const row of SHEET_ROWS)
			expect(['', ...Object.keys(TAGS)], row.code).toContain(row.status);
	});

	it('shows every row the sheet marks for the site, and no other', () => {
		const onSite = SHEET_ROWS.filter((row) => row.onSite).map((row) => row.code);
		expect(WORKS.map((work) => work.slug).sort()).toEqual(onSite.sort());
	});

	it("keeps the sheet's words: title, technique in both languages and size", () => {
		for (const row of SHEET_ROWS.filter((candidate) => candidate.onSite)) {
			const work = findWork(row.code);
			expect(work?.title ?? '', row.code).toBe(row.title);
			expect(work?.medium?.es ?? '', row.code).toBe(row.medium);
			// A technique only in English shows in neither language: on 24 Dec 2026 obra-14 had
			// «Madera tallada» there and nothing in «Técnica», and this line stopped the deploy.
			expect(work?.medium?.en ?? '', row.code).toBe(row.medium && (row.mediumEn || row.medium));
			expect(work?.dimensions?.es ?? '', row.code).toBe(row.dimensions);
		}
	});

	it('puts in the PDF catalog only the works the sheet marks for it', () => {
		for (const row of SHEET_ROWS) expect(PDF_WORKS.has(row.code), row.code).toBe(row.inPdf);
	});
});

describe('dimensionsInEnglish', () => {
	it('keeps the figures and swaps the words around them', () => {
		expect(dimensionsInEnglish('220 × 90 × 10 cm')).toBe('220 × 90 × 10 cm');
		expect(dimensionsInEnglish('3 piezas · 100 × 185 × 22 cm')).toBe(
			'3 pieces · 100 × 185 × 22 cm'
		);
		expect(dimensionsInEnglish('100 cm de diámetro × 9 cm de profundidad')).toBe(
			'100 cm diameter × 9 cm deep'
		);
		expect(dimensionsInEnglish('Tamaños varios')).toBe('Various sizes');
		expect(dimensionsInEnglish('Varias medidas')).toBe('Various sizes');
	});
});

describe('findWork', () => {
	it('finds every work by its slug', () => {
		for (const work of WORKS) expect(findWork(work.slug)).toBe(work);
	});

	it('returns nothing for a slug that is not a work', () => {
		expect(findWork('no-existe')).toBeUndefined();
	});
});

describe('catalogNumber', () => {
	it('pads the number to two digits', () => {
		expect(catalogNumber(7)).toBe('07');
		expect(catalogNumber(34)).toBe('34');
	});
});

describe('photos on disk', () => {
	it('has the whole view from the catalog for every catalog work', () => {
		for (const work of CATALOG_WORKS) {
			expect(existsSync(`${ASSETS}/catalog/${catalogNumber(work.n)}-1.jpg`)).toBe(true);
		}
	});

	it('keeps full size photos in folders named like a code, none of them empty', () => {
		// A folder may outlive its work: the sheet never deletes photos, so a work that comes
		// back finds its photos still there. Such a folder is simply not shown.
		const folders = readdirSync(`${ASSETS}/works`, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name);
		expect(folders.length).toBeGreaterThan(0);
		for (const folder of folders) {
			expect(folder).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
			expect(readdirSync(`${ASSETS}/works/${folder}`).length, folder).toBeGreaterThan(0);
		}
	});

	it('has full size photos for every work that is not in the catalog', () => {
		// The sheet names a photo by the kind of file Drive sends (01.png), and the site shows them all.
		const first = ['jpg', 'jpeg', 'png', 'webp'].map((type) => `01.${type}`);
		for (const work of WORKS.slice(CATALOG_WORKS.length)) {
			const found = first.some((name) => existsSync(`${ASSETS}/works/${work.slug}/${name}`));
			expect(found, work.slug).toBe(true);
		}
	});
});
