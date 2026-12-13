import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LISTED_WORKS, PHOTOGRAPHED_WORKS } from '#lib/content/images.ts';
import { findWork } from '#lib/content/works.ts';
import { firstPhotoFile } from './work-photo.ts';

describe('work-photo', () => {
	it("finds a work's own first photo, the one that hangs on the wall", () => {
		const guijarro = findWork('guijarro');
		expect(guijarro && firstPhotoFile(guijarro)).toMatch(/assets\/works\/guijarro\/01\.\w+$/);
	});

	it('falls back on the small catalog photo for a work that has no photo of its own', () => {
		const duna = findWork('duna-banada-en-peltre');
		expect(duna && firstPhotoFile(duna)).toMatch(/assets\/catalog\/\d{2}-1\.jpg$/);
	});

	it('finds a photo that exists for every work the site shows', () => {
		for (const work of [...PHOTOGRAPHED_WORKS, ...LISTED_WORKS]) {
			const file = firstPhotoFile(work);
			expect(file, work.slug).not.toBeNull();
			expect(existsSync(file ?? ''), work.slug).toBe(true);
		}
	});

	it('finds nothing for a work that is not on the site', () => {
		expect(firstPhotoFile({ slug: 'no-existe', title: 'No existe' })).toBeNull();
	});
});
