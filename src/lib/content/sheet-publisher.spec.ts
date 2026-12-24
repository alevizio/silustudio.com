import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { sheetSource } from '../../../tools/sync-works.ts';
import { CATALOG_ORDER } from './catalog-order.ts';
import type { SheetRow } from './sheet-row.ts';
import { SHEET_ROWS } from './works.sheet.ts';

/** A row of the tab "Obras" as the script reads it. */
interface Row extends SheetRow {
	line: number;
	photos: string;
}

interface Photo {
	id: string;
	name: string;
	modifiedTime: string;
}

interface Change {
	added: string[];
	changed: string[];
	removed: string[];
}

interface Context {
	catalog: Set<string>;
	photographed: Set<string>;
	folders: Record<number, { files: Photo[] } | { error: string }>;
}

/** The plain JavaScript part of the sheet's script, the part that does not talk to Google. */
interface Publisher {
	COLUMNS: Record<string, string>;
	readRows: (values: unknown[][], links: string[]) => Row[];
	fillCodes: (rows: Row[]) => { line: number; code: string }[];
	problemsOf: (
		rows: Row[],
		context: Context
	) => { blocking: Record<number, string[]>; notes: string[] };
	rowsForSite: (rows: Row[], blocking: Record<number, string[]>, before: SheetRow[]) => SheetRow[];
	differences: (before: SheetRow[], after: SheetRow[]) => Change;
	sheetFile: (rows: readonly SheetRow[]) => string;
	readSheetFile: (text: string) => SheetRow[];
	catalogCodes: (text: string) => Set<string>;
	photoPlan: (
		files: Photo[],
		published: string | undefined,
		onSite: string[]
	) => { action: string; contents?: string };
	photoName: (index: number, type: string) => string;
	inOrder: (files: Photo[]) => Photo[];
	sizedThumbnail: (address: string) => string;
	folderIdOf: (address: string) => string;
	linkOf: (text: unknown, link: string | null, formula: string) => string;
	codeFromTitle: (title: string) => string;
	summary: (change: Change, photos: string[], rows: SheetRow[]) => string;
	commitMessage: (change: Change, photos: string[]) => string;
	parseRequest: (text: unknown) => { action: string } | null;
	statusOf: (
		cells: Record<'state' | 'when' | 'changed' | 'problems', string>,
		phase: string | null
	) => { phase: string; state: string; when: string; changed: string; problems: string[] };
}

const SCRIPT = 'tools/sheet-publisher/publisher.js';
const context = vm.createContext({});
// The script is ours, from the repository, run as Apps Script runs it: one plain script.
vm.runInContext(readFileSync(SCRIPT, 'utf8'), context, { filename: SCRIPT });
const publisher: Publisher = vm.runInContext(
	`({ COLUMNS, readRows, fillCodes, problemsOf, rowsForSite, differences, sheetFile, readSheetFile,
		catalogCodes, photoPlan, photoName, inOrder, sizedThumbnail, folderIdOf, linkOf, codeFromTitle,
		summary, commitMessage, parseRequest, statusOf })`,
	context
);

/** The headings of the tab "Obras", in the sheet's own order, private columns included. */
const HEADINGS = [
	'Fecha',
	'Código',
	'Título',
	'Técnica',
	'Technique (inglés)',
	'Medidas',
	'Estado',
	'En la web',
	'En el PDF',
	'Fotos en Google Drive',
	'Instagram',
	'Ver en la web',
	'Precio (privado)',
	'Notas (privado)'
];

/** A line of the tab "Obras", as Google hands its cells to the script. */
const line = (cells: Partial<Record<string, unknown>>): unknown[] =>
	HEADINGS.map((heading) => cells[heading] ?? '');

const FOLDER = 'https://drive.google.com/drive/folders/1lVofNygDY6IKJ0XmZg7qXruzoTKl1UY5';
const photo = (id: string, name: string, modifiedTime = '2026-11-23T10:00:00Z'): Photo => ({
	id,
	name,
	modifiedTime
});

/** A row as readRows gives it. */
const row = (line: number, fields: Partial<Row>): Row => ({
	line,
	code: '',
	title: '',
	medium: '',
	mediumEn: '',
	dimensions: '',
	status: '',
	onSite: true,
	inPdf: false,
	photos: '',
	...fields
});

const nothing: Context = { catalog: new Set(), photographed: new Set(), folders: {} };

describe('readRows', () => {
	it('takes the public columns of each work, with its row number, and leaves the private ones', () => {
		const rows = publisher.readRows(
			[
				HEADINGS,
				line({
					Fecha: '11/11/2026',
					Código: ' guijarro ',
					Título: 'Guijarro',
					Técnica: 'Madera tallada  revestida en arena.',
					Medidas: 'Tamaños varios.',
					Estado: 'Vendida',
					'En la web': true,
					'En el PDF': false,
					'Precio (privado)': 'USD 4000',
					'Notas (privado)': 'Cliente de Punta'
				}),
				line({ Fecha: '12/11/2026' }),
				line({ Código: 'obra-41', 'En la web': 'VERDADERO', 'En el PDF': 'Sí' })
			],
			['', '', FOLDER]
		);
		expect(rows).toEqual([
			row(2, {
				code: 'guijarro',
				title: 'Guijarro',
				medium: 'Madera tallada revestida en arena',
				dimensions: 'Tamaños varios',
				status: 'Vendida'
			}),
			row(4, { code: 'obra-41', inPdf: true, photos: FOLDER })
		]);
		expect(JSON.stringify(rows)).not.toMatch(/USD|Cliente/);
	});

	it('reads the headings under a row above them, and numbers the rows as the sheet does', () => {
		const rows = publisher.readRows(
			[
				['Actualizar la web', '', '', 'Listo: ya está en la web. (21/12/2026 14:28)'],
				HEADINGS,
				line({ Código: 'guijarro', Título: 'Guijarro', 'En la web': true })
			],
			[FOLDER]
		);
		expect(rows).toEqual([row(3, { code: 'guijarro', title: 'Guijarro', photos: FOLDER })]);
	});

	it('refuses a sheet that lost one of its columns, and names it', () => {
		const headings = HEADINGS.filter((heading) => heading !== 'Código');
		expect(() => publisher.readRows([headings], [])).toThrow('le falta la columna «Código»');
	});

	it('reads the sheet as it is today without changing a word', () => {
		// The first publication must not touch a single work: the rows read back exactly.
		const values = [
			HEADINGS,
			...SHEET_ROWS.map((work) =>
				line({
					Código: work.code,
					Título: work.title,
					Técnica: work.medium,
					'Technique (inglés)': work.mediumEn,
					Medidas: work.dimensions,
					Estado: work.status,
					'En la web': work.onSite,
					'En el PDF': work.inPdf
				})
			)
		];
		const rows = publisher.readRows(values, []);
		const site = publisher.rowsForSite(rows, {}, []);
		expect(publisher.sheetFile(site)).toBe(readFileSync('src/lib/content/works.sheet.ts', 'utf8'));
	});
});

describe('linkOf and folderIdOf', () => {
	it('finds the address in the text of a cell, in its link, or in a HYPERLINK formula', () => {
		expect(publisher.linkOf(FOLDER, null, '')).toBe(FOLDER);
		expect(publisher.linkOf('CATALOGO', FOLDER, '')).toBe(FOLDER);
		expect(publisher.linkOf('CATALOGO', null, `=HYPERLINK("${FOLDER}";"CATALOGO")`)).toBe(FOLDER);
		expect(publisher.linkOf('nada', null, '')).toBe('');
	});

	it('reads the folder from the addresses Drive gives, and nothing from any other', () => {
		const id = '1lVofNygDY6IKJ0XmZg7qXruzoTKl1UY5';
		expect(publisher.folderIdOf(FOLDER)).toBe(id);
		expect(
			publisher.folderIdOf(`https://drive.google.com/drive/u/1/folders/${id}?usp=sharing`)
		).toBe(id);
		expect(publisher.folderIdOf(`https://drive.google.com/open?id=${id}`)).toBe(id);
		expect(publisher.folderIdOf('https://www.instagram.com/p/abc/')).toBe('');
	});
});

describe('fillCodes', () => {
	it('makes a code from the title of a row that has none, different from every other', () => {
		const rows = [
			row(2, { code: 'duna-banada-en-peltre', title: 'Duna bañada en peltre' }),
			row(3, { title: 'Duna bañada en peltre' }),
			row(4, { title: '  Ser antiguo (díptico) ' }),
			row(5, { title: '' })
		];
		expect(publisher.fillCodes(rows)).toEqual([
			{ line: 3, code: 'duna-banada-en-peltre-2' },
			{ line: 4, code: 'ser-antiguo-diptico' }
		]);
		expect(rows.map((each) => each.code)).toEqual([
			'duna-banada-en-peltre',
			'duna-banada-en-peltre-2',
			'ser-antiguo-diptico',
			''
		]);
	});
});

describe('problemsOf', () => {
	/** What a work of the PDF catalog always has. */
	const sized = { medium: 'Peltre', dimensions: '40 x 30 cm' };

	it('says in Spanish, row by row, what keeps a row off the site', () => {
		const rows = [
			row(2, { code: 'Mar de Fondo', title: 'Mar de fondo' }),
			row(3, { code: 'guijarro', title: 'Guijarro', ...sized }),
			row(4, { code: 'guijarro', title: 'Otra vez', ...sized }),
			row(5, { code: 'sin-titulo', onSite: false }),
			row(6, { code: 'cause', title: 'Cause', status: 'Prestada', ...sized }),
			row(7, { code: 'obra-72', onSite: true }),
			row(8, { code: 'obra-73', onSite: true, photos: FOLDER }),
			row(9, { code: 'obra-74', onSite: true, photos: FOLDER }),
			row(10, {}),
			row(11, { code: 'obra-15', onSite: false, dimensions: FOLDER }),
			// The site calls a work with no title by its number in two figures, obra-07.
			row(12, { code: 'obra-7', photos: FOLDER })
		];
		const { blocking, notes } = publisher.problemsOf(rows, {
			catalog: new Set(['guijarro', 'cause']),
			photographed: new Set(),
			folders: {
				8: { error: 'no puedo abrir su carpeta de fotos' },
				9: { files: [] },
				12: { files: [photo('a', '01.jpg')] }
			}
		});
		expect(blocking).toEqual({
			2: [expect.stringContaining('el Código solo puede tener minúsculas sin acentos')],
			4: ['Fila 4 (guijarro): ese Código ya está en la fila 3.'],
			5: ['Fila 5 (sin-titulo): falta el Título.'],
			6: [expect.stringContaining('«Prestada» no es una de las etiquetas')],
			7: [expect.stringContaining('hace falta el enlace a la carpeta de sus fotos')],
			8: ['Fila 8 (obra-73): no puedo abrir su carpeta de fotos.'],
			9: ['Fila 9 (obra-74): su carpeta de fotos no tiene fotos adentro.'],
			10: ['Fila 10: falta el Código, o un Título para armarlo.'],
			11: [
				'Fila 11 (obra-15): en «Medidas» hay un enlace. El enlace a la carpeta de fotos va en «Fotos en Google Drive».'
			],
			12: ['Fila 12 (obra-7): falta el Título.']
		});
		expect(notes).toEqual([]);
	});

	it('keeps a catalog work as it is without its technique or size, and notes a technique only in English', () => {
		// Either would drop the work from the site and stop its deploy, as obra-14's English
		// technique did on 24 Dec 2026, when «Técnica» was empty.
		const rows = [
			row(2, { code: 'guijarro', title: 'Guijarro', dimensions: '40 x 30 cm' }),
			row(3, { code: 'cause', title: 'Cause', mediumEn: 'Pewter' }),
			row(4, { code: 'obra-14', mediumEn: 'Madera tallada' }),
			row(5, { code: 'reencause', title: 'Reencause', onSite: false })
		];
		const { blocking, notes } = publisher.problemsOf(rows, {
			catalog: new Set(['guijarro', 'cause', 'reencause']),
			photographed: new Set(['obra-14']),
			folders: {}
		});
		expect(blocking).toEqual({
			2: ['Fila 2 (guijarro): es una obra del catálogo y le falta la Técnica.'],
			3: [
				'Fila 3 (cause): es una obra del catálogo y le falta la Técnica.',
				'Fila 3 (cause): es una obra del catálogo y le faltan las Medidas.'
			]
		});
		expect(notes).toEqual([
			'Fila 4 (obra-14): la técnica está en «Technique (inglés)» y falta en «Técnica». La web solo muestra la de «Técnica».'
		]);
	});

	it('lets a work show with the photos it already has, and only notes a folder it cannot use', () => {
		const rows = [
			row(2, { code: 'guijarro', title: 'Guijarro', ...sized }),
			row(3, { code: 'obra-41', photos: FOLDER }),
			row(4, { code: 'obra-42', onSite: false })
		];
		const { blocking, notes } = publisher.problemsOf(rows, {
			catalog: new Set(['guijarro']),
			photographed: new Set(['obra-41']),
			folders: { 3: { files: [] } }
		});
		expect(blocking).toEqual({});
		expect(notes).toEqual([
			'Fila 3 (obra-41): su carpeta de fotos no tiene fotos adentro. En la web quedan sus fotos de antes.'
		]);
	});

	it('finds nothing wrong with a good new work that brings its photos', () => {
		const rows = [row(2, { code: 'mar-de-fondo', title: 'Mar de fondo', photos: FOLDER })];
		const folders = { 2: { files: [photo('a', '01.jpg')] } };
		expect(publisher.problemsOf(rows, { ...nothing, folders })).toEqual({
			blocking: {},
			notes: []
		});
	});
});

describe('rowsForSite', () => {
	const site = (fields: Partial<SheetRow>): SheetRow => ({
		code: '',
		title: '',
		medium: '',
		mediumEn: '',
		dimensions: '',
		status: '',
		onSite: true,
		inPdf: false,
		...fields
	});
	const today = [site({ code: 'guijarro', title: 'Guijarro' }), site({ code: 'obra-41' })];

	it('takes a good row as the sheet has it, and a row with a problem as the site has it', () => {
		const rows = [
			row(2, { code: 'nueva', title: 'Nueva', photos: FOLDER }),
			row(3, { code: 'guijarro', title: 'Guijarro', status: 'Vendida' }),
			row(4, { code: 'obra-41', status: 'Prestada' }),
			row(5, { code: 'rota', status: 'Prestada' })
		];
		const site = publisher.rowsForSite(rows, { 4: ['…'], 5: ['…'] }, today);
		expect(site.map((work) => [work.code, work.status])).toEqual([
			['nueva', ''],
			['guijarro', 'Vendida'],
			['obra-41', '']
		]);
		expect(Object.keys(site[0])).toEqual(Object.keys(SHEET_ROWS[0]));
	});

	it('keeps a work as the site has it when the problem is its Código, as in "Guijarro" (20 Dec 2026)', () => {
		const rows = [
			row(2, { code: 'Guijarro', title: 'Guijarro', status: 'Disponible' }),
			row(3, { code: 'obra-41' })
		];
		const site = publisher.rowsForSite(rows, { 2: ['…'] }, today);
		expect(site.map((work) => [work.code, work.status])).toEqual([
			['guijarro', ''],
			['obra-41', '']
		]);
	});

	it('leaves a work to the row that has its Código, not to a row whose Código is the problem', () => {
		const rows = [
			row(2, { code: 'Guijarro', title: 'Guijarro' }),
			row(3, { code: 'guijarro', title: 'Guijarro', status: 'Vendida' })
		];
		const site = publisher.rowsForSite(rows, { 2: ['…'] }, today);
		expect(site.map((work) => [work.code, work.status])).toEqual([['guijarro', 'Vendida']]);
	});

	it('tells what is new, what changed and what left the sheet', () => {
		const after = [
			today[0],
			{ ...today[1], title: 'Mar adentro' },
			site({ code: 'nueva', title: 'Nueva' })
		];
		const change = publisher.differences(today, after);
		expect(change).toEqual({ added: ['nueva'], changed: ['obra-41'], removed: [] });
		expect(publisher.differences(today, [today[0]]).removed).toEqual(['obra-41']);
		expect(publisher.summary(change, ['nueva'], after)).toBe(
			'Nuevas: Nueva. Cambiadas: Mar adentro. Fotos nuevas: Nueva.'
		);
		expect(publisher.commitMessage(change, ['nueva'])).toMatch(
			/^chore\(works\): publish from the sheet "Silu Obras"\n[\s\S]*New: nueva\nChanged: obra-41\nPhotos: nueva$/
		);
	});
});

describe('the file the site reads', () => {
	it('is written by the sheet exactly as npm run sync writes it', () => {
		expect(publisher.sheetFile(SHEET_ROWS)).toBe(sheetSource(SHEET_ROWS));
	});

	it('is read back by the sheet as the rows it holds', () => {
		const text = readFileSync('src/lib/content/works.sheet.ts', 'utf8');
		expect(publisher.readSheetFile(text)).toEqual(SHEET_ROWS);
	});

	it('names the catalog works the sheet may show with only their catalog photos', () => {
		const codes = publisher.catalogCodes(readFileSync('src/lib/content/catalog-order.ts', 'utf8'));
		expect([...codes]).toEqual([...CATALOG_ORDER]);
	});
});

describe('photos', () => {
	const files = [photo('a', '01.jpg'), photo('b', '02.jpg')];
	const contents = 'a@2026-11-23T10:00:00Z b@2026-11-23T10:00:00Z';

	it('brings the folder of a work that has no photos on the site yet', () => {
		expect(publisher.photoPlan(files, undefined, [])).toEqual({ action: 'replace', contents });
	});

	it('keeps the photos already on the site until the artists change the folder', () => {
		const onSite = ['src/lib/assets/works/guijarro/01.jpg'];
		expect(publisher.photoPlan(files, undefined, onSite)).toEqual({ action: 'adopt', contents });
		expect(publisher.photoPlan(files, contents, onSite)).toEqual({ action: 'none' });
		const changed = [photo('a', '01.jpg', '2026-11-24T09:00:00Z'), files[1]];
		expect(publisher.photoPlan(changed, contents, onSite).action).toBe('replace');
		expect(publisher.photoPlan([], contents, onSite)).toEqual({ action: 'none' });
	});

	it('orders photos by name the way people count, and names them by their place', () => {
		const names = publisher.inOrder([
			photo('c', '10.jpg'),
			photo('a', '2.jpg'),
			photo('b', '1.jpg')
		]);
		expect(names.map((file) => file.name)).toEqual(['1.jpg', '2.jpg', '10.jpg']);
		expect(publisher.photoName(0, 'image/jpeg')).toBe('01.jpg');
		expect(publisher.photoName(11, 'image/png')).toBe('12.png');
	});

	it('asks Drive for each photo at the size of the photos on the site', () => {
		expect(
			publisher.sizedThumbnail('https://lh3.googleusercontent.com/drive-storage/AJQ=s220')
		).toBe('https://lh3.googleusercontent.com/drive-storage/AJQ=s2250');
	});
});

describe('the script as Apps Script reads it', () => {
	it('uses no logical assignment (??=, ||=, &&=), which Apps Script cannot parse', () => {
		expect(readFileSync(SCRIPT, 'utf8')).not.toMatch(/\?\?=|\|\|=|&&=/);
	});
});

describe('a sheet left open since an earlier menu', () => {
	// Google makes the menu when the sheet opens, and a click calls its function by name. Lucila's
	// sheet, open since before 21 Dec 2026, still had «Publicar ahora» on 24 Dec, and choosing it
	// said «Función de script no encontrada: publishNow».
	const OLD_MENUS = [
		['Publicar ahora', 'publishNow'],
		['Conectar con GitHub…', 'connectGitHub'],
		['Activar la publicación', 'setUp'],
		['Nueva contraseña para la página…', 'newPagePassword']
	];

	/** The script with Google stubbed: what it shows on screen, and whether it published. */
	const sheetOpenSince = () => {
		const seen: string[] = [];
		const google = vm.createContext({
			SpreadsheetApp: {
				getUi: () => ({
					createMenu: (menu: string) => ({
						addItem: (item: string, name: string) => ({
							addToUi: () => seen.push(`menu ${menu}: ${item} = ${name}`)
						})
					})
				}),
				getActive: () => ({
					getSheetByName: () => ({}),
					toast: (text: string) => seen.push(`note ${text}`)
				})
			},
			ScriptApp: {}
		});
		vm.runInContext(readFileSync(SCRIPT, 'utf8'), google, { filename: SCRIPT });
		google.publish = () => seen.push('published');
		google.statusCells = () => ({
			state: 'Publicando: la web se actualiza en unos 5 minutos.',
			when: '',
			changed: '',
			problems: 'Nada.'
		});
		return { seen, run: (code: string): unknown => vm.runInContext(code, google) };
	};

	it('still has the function of every item an earlier menu had', () => {
		const { run } = sheetOpenSince();
		for (const [, name] of OLD_MENUS) expect(run(`typeof ${name}`)).toBe('function');
	});

	it('publishes from «Publicar ahora», and puts today’s menu in its place', () => {
		const { seen, run } = sheetOpenSince();
		run('publishNow()');
		expect(seen).toEqual([
			'menu Web: Actualizar la web = updateWeb',
			'published',
			'note Publicando: la web se actualiza en unos 5 minutos. Los detalles están en la pestaña «Publicar».'
		]);
	});

	it('only puts today’s menu in place from the items that are gone', () => {
		for (const name of ['connectGitHub', 'newPagePassword', 'setUp']) {
			const { seen, run } = sheetOpenSince();
			run(`${name}()`);
			expect(seen).toEqual([
				'menu Web: Actualizar la web = updateWeb',
				'note Ahora se publica con el menú Web, «Actualizar la web».'
			]);
		}
	});
});

describe('what the tab says after the deploy', () => {
	const FAILED = { status: 'completed', conclusion: 'failure' };
	const SAID = " Dice: obra-14: expected '' to be 'Madera tallada'";

	/** The script with GitHub and the sheet stubbed, its settings, and what the tab was told. */
	const deployOfCommit = (runs: object[], failureOf = () => SAID) => {
		const settings = new Map([
			['deploying', '2d0b418'],
			['deployChecks', '0']
		]);
		const told: object[] = [];
		const trigger = { timeBased: () => trigger, after: () => trigger, create: () => trigger };
		const google = vm.createContext({
			PropertiesService: {
				getScriptProperties: () => ({
					getProperty: (key: string) => settings.get(key) ?? null,
					setProperty: (key: string, value: string) => settings.set(key, value),
					deleteProperty: (key: string) => settings.delete(key)
				})
			},
			ScriptApp: { getProjectTriggers: () => [], newTrigger: () => trigger },
			console: { error: () => {} }
		});
		vm.runInContext(readFileSync(SCRIPT, 'utf8'), google, { filename: SCRIPT });
		google.github = () => ({ workflow_runs: runs });
		google.failureOf = failureOf;
		google.show = (report: object) => told.push(report);
		return { settings, told, run: (code: string): unknown => vm.runInContext(code, google) };
	};

	it('says the site does not show the sheet when the deploy of its last commit failed (24 Dec 2026)', () => {
		const { run } = deployOfCommit([FAILED]);
		expect(run('alreadyOnGitHub("2d0b418")')).toEqual({
			phase: 'failed',
			state: `No se publicó. La web sigue como estaba y Ale recibió un aviso de GitHub.${SAID}`
		});
	});

	it('says nothing changed when that deploy published it, is under way, or never ran', () => {
		for (const runs of [
			[{ status: 'completed', conclusion: 'success' }],
			[{ status: 'in_progress' }],
			[]
		]) {
			const { run } = deployOfCommit(runs);
			expect(run('alreadyOnGitHub("2d0b418")')).toEqual({
				phase: 'unchanged',
				state: 'Sin cambios: la web ya muestra lo que dice la hoja.'
			});
		}
	});

	it('tells the tab once the deploy ends, and only then stops checking', () => {
		const done = deployOfCommit([{ status: 'completed', conclusion: 'success' }]);
		done.run('checkDeploy()');
		expect(done.told).toEqual([{ phase: 'done', state: 'Listo: ya está en la web.' }]);
		expect(done.settings.has('deploying')).toBe(false);

		const failed = deployOfCommit([FAILED]);
		failed.run('checkDeploy()');
		expect(failed.told).toEqual([
			{
				phase: 'failed',
				state: `No se publicó. La web sigue como estaba y Ale recibió un aviso de GitHub.${SAID}`
			}
		]);
		expect(failed.settings.has('deploying')).toBe(false);
	});

	it('checks again when GitHub cannot say why the deploy failed, instead of saying «Publicando» for good', () => {
		const { run, told, settings } = deployOfCommit([FAILED], () => {
			throw new Error('GitHub GET commits/2d0b418/check-runs: 502');
		});
		run('checkDeploy()');
		expect(told).toEqual([]);
		expect(settings.get('deploying')).toBe('2d0b418');
	});
});

describe('the page silustudio.com/actualizar', () => {
	it('takes only a request of the page: an action it knows, and nothing else of it', () => {
		expect(publisher.parseRequest('{"action":"publish"}')).toEqual({ action: 'publish' });
		// The page asked for a password until 21 Dec 2026: one still open in a browser keeps working.
		expect(publisher.parseRequest('{"action":"status","password":"abcd"}')).toEqual({
			action: 'status'
		});
		for (const text of ['', 'nada', 'null', '12', '{"action":"delete"}', '{}', undefined]) {
			expect(publisher.parseRequest(text)).toBeNull();
		}
	});

	it('answers with the tab "Publicar", its problems one by one', () => {
		const cells = {
			state: 'Publicando: la web se actualiza en unos 5 minutos.',
			when: '30/11/2026 14:05',
			changed: 'Nuevas: Marea.',
			problems: 'Fila 12 (marea): falta la carpeta.\nFila 14 (ola):  falta el título.'
		};
		expect(publisher.statusOf(cells, 'deploying')).toEqual({
			phase: 'deploying',
			state: 'Publicando: la web se actualiza en unos 5 minutos.',
			when: '30/11/2026 14:05',
			changed: 'Nuevas: Marea.',
			problems: ['Fila 12 (marea): falta la carpeta.', 'Fila 14 (ola): falta el título.']
		});
		const empty = publisher.statusOf({ state: '', when: '', changed: '', problems: 'Nada.' }, null);
		expect(empty).toEqual({ phase: 'idle', state: '', when: '', changed: '', problems: [] });
	});
});
