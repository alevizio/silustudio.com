import { error } from '@sveltejs/kit';
import sharp from 'sharp';
import { ORDERED_WORKS } from '#lib/content/images.ts';
import { findWork } from '#lib/content/works.ts';
import { firstPhotoFile } from '#lib/server/work-photo.ts';
import type { EntryGenerator, RequestHandler } from './$types';

/*
 * A small photo of each work at a stable address, /obras/<código>/foto.jpg, written when the
 * site is built. The Google Sheet "Silu Obras" shows it beside each row with
 * =IMAGE("https://www.silustudio.com/obras/"&<código>&"/foto.jpg"): a sheet can only show a
 * photo that anyone can open, and the artists' Drive folders are private.
 */
export const prerender = true;

/** Longest side of the photo, in pixels: enough for a cell, light for a sheet of 90 rows. */
const SIZE = 480;

export const entries: EntryGenerator = () =>
	ORDERED_WORKS.filter((work) => firstPhotoFile(work)).map(({ slug }) => ({ slug }));

export const GET: RequestHandler = async ({ params }) => {
	const work = findWork(params.slug);
	const file = work ? firstPhotoFile(work) : null;
	if (!file) error(404, 'Obra sin foto');
	const photo = await sharp(file)
		.rotate()
		.resize(SIZE, SIZE, { fit: 'inside', withoutEnlargement: true })
		.jpeg({ quality: 78, mozjpeg: true })
		.toBuffer();
	return new Response(new Uint8Array(photo), { headers: { 'content-type': 'image/jpeg' } });
};
