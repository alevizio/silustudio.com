import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { CATALOG_WORKS, catalogNumber, type Work } from '#lib/content/works.ts';

const ASSETS = path.resolve('src/lib/assets');
const PHOTO = /\.(jpe?g|png|webp)$/i;

/** The photos of a folder whose names pass `keep`, in file name order, as full paths. */
const photosIn = (folder: string, keep: (name: string) => boolean = () => true): string[] =>
	existsSync(folder)
		? readdirSync(folder)
				.filter((name) => PHOTO.test(name) && keep(name))
				.sort()
				.map((name) => path.join(folder, name))
		: [];

/**
 * The file of a work's first photo, the one that hangs on the wall (see photosOf in
 * images.ts): its own first full size photo, or else the first of its small catalog photos.
 * Null for a work with neither.
 */
export const firstPhotoFile = (work: Work): string | null => {
	const own = photosIn(path.join(ASSETS, 'works', work.slug));
	if (own.length > 0) return own[0];
	const listed = CATALOG_WORKS.find((candidate) => candidate.slug === work.slug);
	if (!listed) return null;
	const prefix = `${catalogNumber(listed.n)}-`;
	return photosIn(path.join(ASSETS, 'catalog'), (name) => name.startsWith(prefix))[0] ?? null;
};
