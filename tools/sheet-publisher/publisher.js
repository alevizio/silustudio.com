/*
 * The script of the Google Sheet "Silu Obras": it publishes the sheet on silustudio.com.
 *
 * It reads the public columns of the tab "Obras", brings the photos of each work's Drive folder
 * at web size, and saves both to the site's GitHub repository in one commit. That commit starts
 * the site's deploy (.github/workflows/deploy.yml), which checks the works, rebuilds the two PDF
 * catalogs and publishes the site, in about twenty minutes.
 *
 * The artists publish when they choose to, never by themselves: once they are done with the
 * sheet, they press the button "Actualizar la web" on top of the tab "Obras" (Ale, 21 Dec 2026).
 * It is a link that opens the page silustudio.com/actualizar, which publishes at once and says
 * how it goes. A button drawn in the sheet would run this script as whoever presses it, so Google
 * would first ask them for permission, and it would not work in the Sheets app on a phone. The
 * page reaches this script as a web app (`doPost`) that runs as the sheet's owner, and has no
 * password, because all it can do is publish what the sheet already says. The row of the button
 * and the tab "Publicar" say, in Spanish, how the last publication went and which rows need
 * fixing.
 *
 * Safe by design:
 * - Only the public columns leave the sheet. Precio and Notas never do.
 * - A row with a problem keeps what the site shows today, and the other rows still go out.
 * - The site only changes once the deploy's checks pass. Until then it stays as it was.
 * - Every publication is one commit on top of main, so any of them can be undone. Nothing is
 *   ever overwritten: if main moved in the meantime, the commit is made again on top of it.
 *
 * This file lives in the repository (tools/sheet-publisher) and is pasted, with appsscript.json,
 * into the sheet's Apps Script project (Extensiones, Apps Script). The README says how, under
 * "The sheet publishes the site". Everything above the line "Apps Script" below is plain
 * JavaScript, tested in src/lib/content/sheet-publisher.spec.ts.
 */

const REPO = 'alevizio/silustudio.com';
const BRANCH = 'main';
const DATA_FILE = 'src/lib/content/works.sheet.ts';
const CATALOG_FILE = 'src/lib/content/catalog-order.ts';
const PHOTOS_FOLDER = 'src/lib/assets/works';
const WORKS_TAB = 'Obras';
const PUBLISH_TAB = 'Publicar';
/** Longest side of a photo on the site, in pixels: the size of the photos already there. */
const PHOTO_SIZE = 2250;
/** A work's page shows every photo of its folder, up to this many. */
const MOST_PHOTOS = 12;
/** More works than this gone from the sheet at once is taken for a slip, and not published. */
const MOST_REMOVED = 5;
/** Time a run may spend bringing photos, in milliseconds. Apps Script stops a run at six minutes. */
const PHOTO_TIME = 4 * 60 * 1000;
/** About how long the site takes to publish a commit, as the artists are told (12 to 22 minutes). */
const DEPLOY_MINUTES = 20;
const DEPLOYING = `Publicando: la web se actualiza en unos ${DEPLOY_MINUTES} minutos.`;

/** The columns of "Obras" the site takes, by their heading. The others never leave the sheet. */
const COLUMNS = {
	code: 'Código',
	title: 'Título',
	medium: 'Técnica',
	mediumEn: 'Technique (inglés)',
	dimensions: 'Medidas',
	status: 'Estado',
	onSite: 'En la web',
	inPdf: 'En el PDF',
	photos: 'Fotos en Google Drive'
};
const TAGS = ['Disponible', 'Reservada', 'Vendida'];
const TICKED = ['TRUE', 'VERDADERO', 'SÍ', 'SI'];
const CODE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const UNTITLED = /^obra-\d+$/;

/** The cells of the tab "Publicar". */
const CELLS = { page: 'B4', state: 'B5', when: 'B6', changed: 'B7', problems: 'B8' };
/** The page the artists publish with: opened with "?publicar", it publishes at once. */
const PAGE = {
	url: 'https://www.silustudio.com/actualizar/?publicar',
	button: 'Actualizar la web'
};
/** The row on top of "Obras", above its headings: the button that opens the page, and how it went. */
const LINK_ROW = { link: 'A1:C1', status: 'D1:H1', lock: 'Botón «Actualizar la web»' };

/** A cell's text, without spaces around it or doubled inside it. */
const tidy = (value) =>
	String(value ?? '')
		.replace(/\s+/g, ' ')
		.trim();

/*
 * The page silustudio.com/actualizar. It sends `{ action }` as text and gets back the tab
 * "Publicar" and where the publication is (its phase: working, deploying, done, unchanged,
 * failed, slow, or idle before the first one).
 */

/** What the page asks, or null when the text is not a request of the page. */
const parseRequest = (text) => {
	try {
		const { action } = JSON.parse(text) ?? {};
		return ['publish', 'status'].includes(action) ? { action } : null;
	} catch {
		return null;
	}
};

/** The tab "Publicar" as the page shows it. */
const statusOf = (cells, phase) => ({
	phase: phase || 'idle',
	state: tidy(cells.state),
	when: tidy(cells.when),
	changed: tidy(cells.changed),
	problems: String(cells.problems ?? '')
		.split('\n')
		.map(tidy)
		.filter((line) => line && line !== 'Nada.')
});

/** What the row on top of "Obras" says next to its button: the tab "Publicar" in a few lines. */
const rowText = (cells) => {
	const { state, when, changed, problems } = statusOf(cells);
	return [
		when ? `${state} (${when})` : state,
		changed,
		...problems.map((problem) => `Para revisar: ${problem}`)
	]
		.filter(Boolean)
		.join('\n');
};

/** A technique or a size the way the site writes them: with no full stop at the end. */
const label = (value) => tidy(value).replace(/\.+$/, '');

const ticked = (value) => value === true || TICKED.includes(tidy(value).toUpperCase());

/** A Código made from a title: lower case, no accents, words joined by hyphens. */
const codeFromTitle = (title) =>
	tidy(title)
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');

/** The address in a cell: its text, its link, or the one inside a =HYPERLINK formula. */
const linkOf = (text, link, formula) => {
	const inFormula = /HYPERLINK\(\s*"([^"]+)"/i.exec(formula || '');
	return (
		[tidy(text), tidy(link), inFormula ? inFormula[1] : ''].find((value) =>
			/^https?:\/\//.test(value)
		) || ''
	);
};

/** The id of the Drive folder an address points to, or nothing if it is not a folder. */
const folderIdOf = (address) => {
	const match = /\/folders\/([-\w]{10,})/.exec(address) || /[?&]id=([-\w]{10,})/.exec(address);
	return match ? match[1] : '';
};

/**
 * Where the headings of the tab "Obras" are, from 0: the first row with the heading «Código».
 * The row with the link to the page sits above them.
 */
const headingsRow = (values) =>
	Math.max(
		0,
		values.findIndex((cells) => cells.some((cell) => tidy(cell) === COLUMNS.code))
	);

/**
 * The works of the tab "Obras", each with the number of its row in the sheet. `values` are the
 * tab's cells. `links` are the addresses in the photos column, one per row under the headings.
 * A row with nothing in it, or only a date, is not a work.
 */
const readRows = (values, links) => {
	const top = headingsRow(values);
	const [headings = [], ...lines] = values.slice(top);
	const at = {};
	const missing = [];
	for (const [key, heading] of Object.entries(COLUMNS)) {
		at[key] = headings.findIndex((cell) => tidy(cell) === heading);
		if (at[key] < 0) missing.push(`«${heading}»`);
	}
	if (missing.length > 0) {
		throw new Friendly(`a la hoja «${WORKS_TAB}» le falta la columna ${missing.join(', ')}.`);
	}
	return lines
		.map((line, index) => ({
			line: top + index + 2,
			code: tidy(line[at.code]),
			title: tidy(line[at.title]),
			medium: label(line[at.medium]),
			mediumEn: label(line[at.mediumEn]),
			dimensions: label(line[at.dimensions]),
			status: tidy(line[at.status]),
			onSite: ticked(line[at.onSite]),
			inPdf: ticked(line[at.inPdf]),
			photos: links[index] || ''
		}))
		.filter((row) => row.code || row.title || row.medium || row.dimensions || row.onSite);
};

/**
 * Gives a Código to every row that has a title and none, made from the title, and different
 * from every other. Returns the rows it filled, so the sheet can show the new codes.
 */
const fillCodes = (rows) => {
	const taken = new Set(rows.map((row) => row.code).filter(Boolean));
	const filled = [];
	for (const row of rows) {
		if (row.code || !row.title) continue;
		const base = codeFromTitle(row.title);
		if (!base) continue;
		let code = base;
		for (let n = 2; taken.has(code); n++) code = `${base}-${n}`;
		taken.add(code);
		row.code = code;
		filled.push({ line: row.line, code });
	}
	return filled;
};

/**
 * What stops a row from reaching the site, by row number, and notes that stop nothing.
 * `catalog` are the codes of the old PDF catalog, which may show with their catalog photos;
 * `photographed` the codes that have photos on the site; `folders` what each row's photo
 * folder holds, by row number: `{ files }` or `{ error }`.
 */
const problemsOf = (rows, { catalog, photographed, folders }) => {
	const blocking = {};
	const notes = [];
	const stop = (row, text) => (blocking[row.line] = blocking[row.line] ?? []).push(text);
	const first = {};
	for (const row of rows) {
		const name = row.code ? `Fila ${row.line} (${row.code})` : `Fila ${row.line}`;
		if (!row.code) {
			stop(row, `${name}: falta el Código, o un Título para armarlo.`);
			continue;
		}
		if (!CODE.test(row.code)) {
			stop(
				row,
				`${name}: el Código solo puede tener minúsculas sin acentos, números y guiones, como duna-banada-en-peltre.`
			);
		} else if (first[row.code]) {
			stop(row, `${name}: ese Código ya está en la fila ${first[row.code]}.`);
		} else first[row.code] = row.line;
		if (!row.title && !UNTITLED.test(row.code)) stop(row, `${name}: falta el Título.`);
		if (row.status && !TAGS.includes(row.status)) {
			stop(row, `${name}: «${row.status}» no es una de las etiquetas (${TAGS.join(', ')}).`);
		}
		// Only a row with a proper code has its folder read, so only it is told about its photos.
		if (!CODE.test(row.code)) continue;
		const folder = folders[row.line];
		const unusable = row.photos && (!folder || folder.error || folder.files.length === 0);
		const why = folder?.error || 'su carpeta de fotos no tiene fotos adentro';
		if (row.onSite && !catalog.has(row.code) && !photographed.has(row.code)) {
			if (!row.photos) {
				stop(
					row,
					`${name}: para mostrarla en la web hace falta el enlace a la carpeta de sus fotos, en «${COLUMNS.photos}».`
				);
			} else if (unusable) stop(row, `${name}: ${why}.`);
		} else if (unusable) notes.push(`${name}: ${why}. En la web quedan sus fotos de antes.`);
	}
	return { blocking, notes };
};

/** A row as the site keeps it, with the fields in the order of src/lib/content/sheet-row.ts. */
const siteRow = (row) => ({
	code: row.code,
	title: row.title,
	medium: row.medium,
	mediumEn: row.mediumEn,
	dimensions: row.dimensions,
	status: row.status,
	onSite: row.onSite,
	inPdf: row.inPdf
});

/**
 * The rows the site gets, in the sheet's order: a good row as the sheet has it, and a row with
 * a problem as the site has it today, or not at all if it is new.
 */
const rowsForSite = (rows, blocking, before) => {
	const today = new Map(before.map((row) => [row.code, row]));
	const inSheet = new Set(rows.map((row) => row.code));
	// When the Código itself is the problem ("Guijarro"), the work is the one under the Código
	// written properly ("guijarro"), unless another row has that one.
	const asToday = (row) => {
		const proper = codeFromTitle(row.code);
		return today.get(row.code) ?? (inSheet.has(proper) ? undefined : today.get(proper));
	};
	const kept = [];
	const seen = new Set();
	for (const row of rows) {
		const next = blocking[row.line] ? asToday(row) : siteRow(row);
		if (next && !seen.has(next.code)) {
			kept.push(next);
			seen.add(next.code);
		}
	}
	return kept;
};

/** The works that are new, changed and gone, by code. */
const differences = (before, after) => {
	const today = new Map(before.map((row) => [row.code, JSON.stringify(row)]));
	const next = new Set(after.map((row) => row.code));
	return {
		added: after.filter((row) => !today.has(row.code)).map((row) => row.code),
		changed: after
			.filter((row) => today.has(row.code) && today.get(row.code) !== JSON.stringify(row))
			.map((row) => row.code),
		removed: before.filter((row) => !next.has(row.code)).map((row) => row.code)
	};
};

/**
 * The file the site reads, for these rows. Exactly what `npm run sync` writes too
 * (`sheetSource` in tools/sync-works.ts), so the file only changes when a work does.
 */
const sheetFile = (rows) => `/*
 * The works, as the Google Sheet "Silu Obras" has them: one row each, in the sheet's order.
 *
 * GENERATED when the artists publish from the sheet's "Publicar" tab (tools/sheet-publisher),
 * or by \`npm run sync\`. Do not edit by hand: change the sheet. works.ts gives these rows the
 * shape the pages use.
 */
import type { SheetRow } from './sheet-row.ts';

export const SHEET_ROWS: readonly SheetRow[] = ${JSON.stringify(rows, null, '\t')};
`;

/** The rows in the file the site reads. */
const readSheetFile = (text) =>
	JSON.parse(text.slice(text.indexOf('= [') + 2, text.lastIndexOf(']') + 1));

/** The codes listed in src/lib/content/catalog-order.ts. */
const catalogCodes = (text) =>
	new Set(
		[...text.slice(text.indexOf('['), text.lastIndexOf(']')).matchAll(/'([a-z0-9-]+)'/g)].map(
			(match) => match[1]
		)
	);

/** The photos of a folder in the order they show: by name, with 2 before 10. */
const inOrder = (files) =>
	[...files].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));

/**
 * What to do with a work's photos. `files` are the photos of its Drive folder, in order,
 * `published` what that folder held the last time its photos went to the site (nothing if they
 * never did), and `onSite` the work's photos in the repository today.
 * Photos already on the site from before the sheet published them stay, until the artists
 * change the folder.
 */
const photoPlan = (files, published, onSite) => {
	if (files.length === 0) return { action: 'none' };
	const contents = files.map((file) => `${file.id}@${file.modifiedTime}`).join(' ');
	if (onSite.length > 0 && published === undefined) return { action: 'adopt', contents };
	if (onSite.length > 0 && published === contents) return { action: 'none' };
	return { action: 'replace', contents };
};

/** A photo's file name on the site: its place in the folder, then the kind of file. */
const photoName = (index, type) =>
	`${String(index + 1).padStart(2, '0')}${
		{ 'image/png': '.png', 'image/webp': '.webp' }[type] || '.jpg'
	}`;

/** The address of a Drive thumbnail at the size of the site's photos. */
const sizedThumbnail = (address) => `${address.replace(/=[\w-]*$/, '')}=s${PHOTO_SIZE}`;

/** A list of works for people: their titles, or their codes while they have none. */
const names = (codes, rows) => {
	const titles = new Map(rows.map((row) => [row.code, row.title || row.code]));
	return codes.map((code) => titles.get(code) || code).join(', ');
};

/** What changed, for the tab "Publicar". */
const summary = (change, photos, rows) =>
	[
		change.added.length > 0 && `Nuevas: ${names(change.added, rows)}.`,
		change.changed.length > 0 && `Cambiadas: ${names(change.changed, rows)}.`,
		change.removed.length > 0 && `Fuera de la hoja: ${names(change.removed, rows)}.`,
		photos.length > 0 && `Fotos nuevas: ${names(photos, rows)}.`
	]
		.filter(Boolean)
		.join(' ');

/** The commit's message, in the repository's language. */
const commitMessage = (change, photos) =>
	[
		'chore(works): publish from the sheet "Silu Obras"',
		'',
		'The artists published from the sheet\'s "Publicar" tab (tools/sheet-publisher).',
		'',
		...change.added.map((code) => `New: ${code}`),
		...change.changed.map((code) => `Changed: ${code}`),
		...change.removed.map((code) => `Gone from the sheet: ${code}`),
		...photos.map((code) => `Photos: ${code}`)
	].join('\n');

/** A problem told to the artists as it is, in Spanish. Any other error is told plainly. */
class Friendly extends Error {}

/* ---------------------------------------------------------------------------------------
 * Apps Script. Everything below talks to Google and GitHub, and is tested by publishing.
 * ------------------------------------------------------------------------------------- */

/**
 * The sheet's own menu, for setting it up. The artists never need it: a menu runs the script as
 * whoever clicks it, so Google would first ask them for permission. They publish with the page.
 */
function onOpen() {
	SpreadsheetApp.getUi()
		.createMenu('Web')
		.addItem('Conectar con GitHub…', 'connectGitHub')
		.addItem('Activar la publicación', 'setUp')
		.addToUi();
}

/**
 * The sheet. A web app or a trigger of this script may not have it as the active one, so its
 * id is kept when the publication is set up.
 */
function spreadsheet() {
	return (
		SpreadsheetApp.getActive() ||
		SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('sheet'))
	);
}

/**
 * Builds the tab "Publicar" and the row on top of "Obras" with the button to the page. Run once,
 * from the menu "Web". The sheet never publishes by itself (Ale, 30 Nov and 21 Dec 2026), so
 * this also removes every trigger an earlier version started: the hourly one, and the one of the
 * tick boxes the page replaced.
 */
function setUp() {
	const book = SpreadsheetApp.getActive();
	PropertiesService.getScriptProperties().setProperty('sheet', book.getId());
	buildPublishTab(book);
	buildLinkRow(book);
	for (const trigger of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(trigger);
	SpreadsheetApp.getUi().alert(
		`Listo: se publica con el botón «${PAGE.button}», arriba de todo en «${WORKS_TAB}».`
	);
}

/** The link to the page, as a cell shows it: as a link, or in the given style. */
function pageLink(style) {
	const link = SpreadsheetApp.newRichTextValue().setText(PAGE.button).setLinkUrl(PAGE.url);
	return (style ? link.setTextStyle(style) : link).build();
}

/**
 * Puts the row with the button to the page on top of "Obras", above its headings, and keeps both
 * rows in view while the tab scrolls. A row already there, as the earlier tick box, is reused.
 */
function buildLinkRow(book) {
	const sheet = book.getSheetByName(WORKS_TAB);
	if (!sheet) return;
	if (headingsRow(sheet.getDataRange().getValues()) === 0) sheet.insertRowBefore(1);
	sheet
		.getRange(1, 1, 1, sheet.getMaxColumns())
		.breakApart()
		.clear()
		.clearDataValidations()
		.setBackground('#efe9dd')
		.setFontColor('#23211e')
		.setVerticalAlignment('middle');
	// A link dressed as a button: dark, with light letters, as on the page it opens.
	const button = SpreadsheetApp.newTextStyle()
		.setForegroundColor('#ffffff')
		.setUnderline(false)
		.setBold(true)
		.setFontSize(12)
		.build();
	sheet
		.getRange(LINK_ROW.link)
		.merge()
		.setBackground('#23211e')
		.setHorizontalAlignment('center')
		.setRichTextValue(pageLink(button));
	sheet.getRange(LINK_ROW.status).merge().setWrap(true).setFontSize(10);
	// Only the owner, and so this script, may change the row: clicking the button shows icons to
	// edit or remove its link right next to it, and a slip there would undo the button.
	for (const old of sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE))
		if (old.getDescription() === LINK_ROW.lock) old.remove();
	const lock = sheet.getRange('1:1').protect().setDescription(LINK_ROW.lock);
	lock.removeEditors(lock.getEditors());
	if (lock.canDomainEdit()) lock.setDomainEdit(false);
	sheet.setRowHeight(1, 44);
	sheet.setFrozenRows(headingsRow(sheet.getDataRange().getValues()) + 1);
	showOnLinkRow(book.getSheetByName(PUBLISH_TAB));
}

/** Keeps the GitHub token in the script's settings, after checking that it opens the repository. */
function connectGitHub() {
	const ui = SpreadsheetApp.getUi();
	const answer = ui.prompt(
		'Conectar con GitHub',
		'Pegá el token de GitHub que tiene permiso sobre el repositorio silustudio.com.',
		ui.ButtonSet.OK_CANCEL
	);
	if (answer.getSelectedButton() !== ui.Button.OK) return;
	const token = answer.getResponseText().trim();
	const response = UrlFetchApp.fetch(`https://api.github.com/repos/${REPO}`, {
		headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
		muteHttpExceptions: true
	});
	const repo = response.getResponseCode() === 200 ? JSON.parse(response.getContentText()) : null;
	if (!repo?.permissions?.push) {
		ui.alert('Ese token no puede escribir en el repositorio silustudio.com. No lo guardé.');
		return;
	}
	PropertiesService.getScriptProperties().setProperty('GITHUB_TOKEN', token);
	ui.alert('Conectado con GitHub.');
}

/**
 * The page silustudio.com/actualizar, which reaches this script as a web app run as its owner.
 * It publishes (or only asks how it goes) and answers with the tab "Publicar". A publication can
 * take a few minutes; meanwhile the page asks how it goes. Two never run at once: `publish` holds
 * a lock, and a press while one is underway is told to wait.
 */
function doPost(event) {
	const request = parseRequest(event?.postData?.contents);
	if (!request) return answer({ ok: false, error: 'request' });
	if (request.action === 'publish') publish();
	const cells = statusCells(spreadsheet().getSheetByName(PUBLISH_TAB));
	const phase = PropertiesService.getScriptProperties().getProperty('phase');
	return answer({ ok: true, ...statusOf(cells, phase) });
}

/** What the tab "Publicar" says about the last publication, cell by cell. */
function statusCells(tab) {
	return Object.fromEntries(
		['state', 'when', 'changed', 'problems'].map((name) => [
			name,
			tab ? tab.getRange(CELLS[name]).getDisplayValue() : ''
		])
	);
}

/** The web app's address opened in a browser: it only says what it is for. */
function doGet() {
	return ContentService.createTextOutput(
		'Esta dirección es la de la página silustudio.com/actualizar.'
	);
}

/** An answer to the page, as JSON. */
function answer(body) {
	return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
		ContentService.MimeType.JSON
	);
}

/** The tab "Publicar": the link to the page, how the last publication went, and how it all works. */
function buildPublishTab(book) {
	// After "Obras", the tab the artists work in, so the sheet opens on that one.
	const tab =
		book.getSheetByName(PUBLISH_TAB) || book.insertSheet(PUBLISH_TAB, book.getNumSheets());
	tab.clear();
	// An earlier version had a tick box here.
	tab.getRange(CELLS.page).clearDataValidations();
	tab.getRange('A1').setValue('Publicar en la web').setFontSize(16).setFontWeight('bold');
	tab
		.getRange('A2')
		.setValue(
			`Escribí en la hoja «${WORKS_TAB}» como siempre. Cuando termines, tocá el botón «${PAGE.button}», arriba de todo en «${WORKS_TAB}», o el enlace de acá abajo: se abre la página de la web, que publica enseguida y te dice cómo va. Tarda unos ${DEPLOY_MINUTES} minutos. Acá abajo también ves cómo va.`
		);
	tab
		.getRange('A4:A8')
		.setValues([['Publicar'], ['Estado'], ['Última vez'], ['Qué cambió'], ['Para revisar']])
		.setFontWeight('bold');
	tab.getRange(CELLS.page).setRichTextValue(pageLink());
	tab
		.getRange('A10:A16')
		.setValues([
			['Cómo se hace'],
			[
				`Obra nueva: una fila con Título, Técnica, Medidas y el enlace a la carpeta de sus fotos en «${COLUMNS.photos}». Tildá «En la web». El Código se arma solo con el Título.`
			],
			[
				'Fotos: en su carpeta de Drive, en el orden en que se ven (01, 02, 03). La primera es la que cuelga en la pared. Para cambiarlas, cambiá las fotos de la carpeta.'
			],
			['Vendida, reservada o disponible: la columna Estado.'],
			['Sacar una obra de la web: destildá «En la web». No borres la fila.'],
			['No cambies el Código de una obra que ya está en la web: es su dirección.'],
			[
				'Si una fila tiene un problema, la web la deja como estaba y publica el resto. El problema aparece arriba, en «Para revisar».'
			]
		]);
	tab.getRange('A10').setFontWeight('bold');
	tab.setColumnWidth(1, 160);
	tab.setColumnWidth(2, 620);
	tab.getRange('A2:B16').setWrap(true).setVerticalAlignment('top');
	tab.getRange('A2:B2').merge();
	for (const row of [11, 12, 13, 14, 15, 16]) tab.getRange(`A${row}:B${row}`).merge();
}

/**
 * Writes how the publication goes in the tab "Publicar", and keeps its phase for the page.
 * Leaves out what it is not given.
 */
function show(report) {
	if (report.phase) PropertiesService.getScriptProperties().setProperty('phase', report.phase);
	const tab = spreadsheet().getSheetByName(PUBLISH_TAB);
	if (!tab) return;
	const when = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd/M/yyyy HH:mm');
	if (report.state !== undefined) {
		tab.getRange(CELLS.state).setValue(report.state);
		tab.getRange(CELLS.when).setValue(when);
	}
	if (report.changed !== undefined) tab.getRange(CELLS.changed).setValue(report.changed);
	if (report.problems !== undefined) {
		tab.getRange(CELLS.problems).setValue(report.problems.join('\n') || 'Nada.');
	}
	showOnLinkRow(tab);
}

/** Repeats the tab "Publicar" in a few lines next to the button on top of "Obras", if it is there. */
function showOnLinkRow(tab) {
	const sheet = spreadsheet().getSheetByName(WORKS_TAB);
	if (!sheet || tidy(sheet.getRange(LINK_ROW.link).getValue()) !== PAGE.button) return;
	sheet.getRange(LINK_ROW.status).setValue(rowText(statusCells(tab)));
}

/** Publishes the sheet, when the page asks. */
function publish() {
	const lock = LockService.getScriptLock();
	if (!lock.tryLock(5000)) {
		show({ state: 'Ya se está publicando. Esperá unos minutos.' });
		return;
	}
	const started = Date.now();
	try {
		// What changed and what to fix stay in view until this run knows its own.
		show({ phase: 'working', state: 'Leyendo la hoja…' });
		const book = spreadsheet();
		const sheet = book.getSheetByName(WORKS_TAB);
		if (!sheet) throw new Friendly(`no encuentro la hoja «${WORKS_TAB}».`);
		const range = sheet.getDataRange();
		const values = range.getValues();
		const headings = values[headingsRow(values)];
		const photoColumn = headings.findIndex((cell) => tidy(cell) === COLUMNS.photos);
		const links = photoColumn < 0 ? [] : photoLinks(range, values, photoColumn);
		const rows = readRows(values, links);
		const codeColumn = headings.findIndex((cell) => tidy(cell) === COLUMNS.code) + 1;
		for (const { line, code } of fillCodes(rows)) sheet.getRange(line, codeColumn).setValue(code);

		const head = github('GET', `git/ref/heads/${BRANCH}`).object.sha;
		const base = github('GET', `git/commits/${head}`).tree.sha;
		const onSite = repositoryPhotos(base);
		const todayText = raw(DATA_FILE, head);
		const today = readSheetFile(todayText);
		const catalog = catalogCodes(raw(CATALOG_FILE, head));

		const folders = {};
		for (const row of rows)
			if (row.photos && CODE.test(row.code)) folders[row.line] = folderOf(row.photos);
		const { blocking, notes } = problemsOf(rows, {
			catalog,
			photographed: new Set(Object.keys(onSite)),
			folders
		});

		const settings = PropertiesService.getScriptProperties();
		const tree = [];
		const contents = {};
		const photographed = [];
		// A work whose new photos cannot come this time: with photos on the site it keeps them,
		// and only gets a note; without, it waits off the site like any row with a problem.
		const holdBack = (row, text, meanwhile) => {
			if (onSite[row.code]) notes.push(`${text}${meanwhile}`);
			else (blocking[row.line] = blocking[row.line] ?? []).push(text);
		};
		for (const row of rows) {
			const files = folders[row.line]?.files?.slice(0, MOST_PHOTOS) ?? [];
			if (blocking[row.line] || !row.onSite || files.length === 0) continue;
			const published = settings.getProperty(`photos:${row.code}`) ?? undefined;
			const plan = photoPlan(files, published, onSite[row.code] || []);
			if (plan.action === 'adopt') contents[row.code] = plan.contents;
			if (plan.action !== 'replace') continue;
			const name = `Fila ${row.line} (${row.code})`;
			if (Date.now() - started > PHOTO_TIME) {
				holdBack(row, `${name}: sus fotos se suben en la próxima publicación.`, '');
				continue;
			}
			try {
				tree.push(...photoEntries(row.code, files, onSite[row.code] || []));
				contents[row.code] = plan.contents;
				photographed.push(row.code);
			} catch (error) {
				console.error(error);
				const why = error instanceof Friendly ? error.message : 'no pude traer sus fotos de Drive';
				holdBack(row, `${name}: ${why}.`, ' En la web quedan sus fotos de antes.');
			}
		}

		const next = rowsForSite(rows, blocking, today);
		const change = differences(today, next);
		if (next.length === 0) throw new Friendly('la hoja no tiene obras, así que no publiqué nada.');
		if (change.removed.length > MOST_REMOVED) {
			throw new Friendly(
				`se irían de la web ${change.removed.length} obras de una vez (${names(change.removed, today)}), porque ya no están en la hoja. Si es a propósito, pedile a Ale que lo publique. Para sacar una obra de la web, destildá «En la web».`
			);
		}
		const problems = [...Object.values(blocking).flat(), ...notes, ...tokenNotes()];
		const nextText = sheetFile(next);
		if (nextText !== todayText)
			tree.push({ path: DATA_FILE, mode: '100644', type: 'blob', content: nextText });

		if (tree.length === 0) {
			remember(settings, contents);
			// The last publication may still be on its way: then that is what the tab says again.
			if (settings.getProperty('deploying')) show({ phase: 'deploying', state: DEPLOYING });
			else
				show({
					phase: 'unchanged',
					state: 'Sin cambios: la web ya muestra lo que dice la hoja.',
					changed: '',
					problems
				});
			return;
		}
		const sha = commit(tree, commitMessage(change, photographed));
		remember(settings, contents);
		settings.setProperty('deploying', sha);
		settings.setProperty('deployChecks', '0');
		show({
			phase: 'deploying',
			state: DEPLOYING,
			changed: summary(change, photographed, next) || 'Solo cambios de forma.',
			problems
		});
		ScriptApp.newTrigger('checkDeploy')
			.timeBased()
			.after(5 * 60 * 1000)
			.create();
	} catch (error) {
		console.error(error);
		show({
			phase: 'failed',
			state: `No se publicó: ${error instanceof Friendly ? error.message : 'algo falló del lado técnico. Ale puede ver el detalle en Extensiones, Apps Script, Ejecuciones.'} La web sigue como estaba.`,
			changed: '',
			problems: []
		});
	} finally {
		lock.releaseLock();
	}
}

/** Keeps what each photo folder held when its photos went to the site. */
function remember(settings, contents) {
	for (const [code, value] of Object.entries(contents))
		settings.setProperty(`photos:${code}`, value);
}

/** The address in each row's photo cell under the headings, wherever the sheet keeps it. */
function photoLinks(range, values, column) {
	const rich = range.getRichTextValues();
	const formulas = range.getFormulas();
	const first = headingsRow(values) + 1;
	return values.slice(first).map((line, index) => {
		const text = rich[first + index][column];
		const link =
			text?.getLinkUrl() ||
			text
				?.getRuns()
				.map((run) => run.getLinkUrl())
				.find(Boolean);
		return linkOf(line[column], link, formulas[first + index][column]);
	});
}

/** The photos of a work's folder, in order, or why they cannot be read. */
function folderOf(address) {
	const id = folderIdOf(address);
	if (!id) return { error: `el enlace de «${COLUMNS.photos}» no es el de una carpeta de Drive` };
	try {
		const files = [];
		let pageToken;
		do {
			const page = Drive.Files.list({
				q: `'${id}' in parents and trashed = false and mimeType contains 'image/'`,
				fields: 'nextPageToken, files(id, name, mimeType, modifiedTime, thumbnailLink)',
				pageSize: 100,
				pageToken,
				supportsAllDrives: true,
				includeItemsFromAllDrives: true
			});
			files.push(...(page.files || []));
			pageToken = page.nextPageToken;
		} while (pageToken);
		return { files: inOrder(files) };
	} catch (error) {
		console.error(error);
		return {
			error: 'no puedo abrir su carpeta de fotos: ponela dentro de una carpeta compartida con Ale'
		};
	}
}

/** The tree entries that replace a work's photos on the site with the ones of its folder. */
function photoEntries(code, files, before) {
	const entries = files.map((file, index) => {
		if (!file.thumbnailLink) {
			throw new Friendly(
				`la foto «${file.name}» todavía se está procesando en Drive: probá en unos minutos`
			);
		}
		const response = UrlFetchApp.fetch(sizedThumbnail(file.thumbnailLink), {
			headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
			muteHttpExceptions: true
		});
		if (response.getResponseCode() !== 200)
			throw new Friendly(`no pude traer la foto «${file.name}»`);
		const blob = response.getBlob();
		const created = github('POST', 'git/blobs', {
			content: Utilities.base64Encode(blob.getBytes()),
			encoding: 'base64'
		});
		return {
			path: `${PHOTOS_FOLDER}/${code}/${photoName(index, blob.getContentType())}`,
			mode: '100644',
			type: 'blob',
			sha: created.sha
		};
	});
	const kept = new Set(entries.map((entry) => entry.path));
	const gone = before
		.filter((path) => !kept.has(path))
		.map((path) => ({ path, mode: '100644', type: 'blob', sha: null }));
	return [...entries, ...gone];
}

/** The photos in the repository, by work: `{ code: [paths] }`. */
function repositoryPhotos(tree) {
	const photos = {};
	for (const entry of github('GET', `git/trees/${tree}?recursive=1`).tree) {
		if (entry.type !== 'blob' || !entry.path.startsWith(`${PHOTOS_FOLDER}/`)) continue;
		const [code, file] = entry.path.slice(PHOTOS_FOLDER.length + 1).split('/');
		if (file && /\.(jpe?g|png|webp)$/i.test(file))
			(photos[code] = photos[code] ?? []).push(entry.path);
	}
	return photos;
}

/**
 * Makes one commit with these tree entries on top of main. If main moved while it was being
 * made, it is made again on top of the new main: nothing that is there is ever overwritten.
 */
function commit(tree, message) {
	for (let attempt = 0; attempt < 3; attempt++) {
		const head = github('GET', `git/ref/heads/${BRANCH}`).object.sha;
		const base = github('GET', `git/commits/${head}`).tree.sha;
		const made = github('POST', 'git/trees', { base_tree: base, tree });
		const next = github('POST', 'git/commits', { message, tree: made.sha, parents: [head] });
		const moved = github(
			'PATCH',
			`git/refs/heads/${BRANCH}`,
			{ sha: next.sha, force: false },
			[422]
		);
		if (moved) return next.sha;
	}
	throw new Friendly('alguien cambió la web al mismo tiempo. Probá de nuevo en un rato.');
}

/** A file of the repository as text, at a commit. */
function raw(path, ref) {
	return github(
		'GET',
		`contents/${path}?ref=${ref}`,
		undefined,
		[],
		'application/vnd.github.raw+json'
	);
}

/**
 * Fetches an address of GitHub's API. Now and then Google cannot reach it at all for a moment
 * ("Address unavailable", 21 Dec 2026): it tries twice more, a few seconds apart, and then says
 * so plainly instead of as a technical failure.
 */
function reachGitHub(address, options) {
	for (let attempt = 1; ; attempt++) {
		try {
			return UrlFetchApp.fetch(address, options);
		} catch (error) {
			console.error(error);
			if (attempt === 3) {
				throw new Friendly('no pude conectarme con GitHub. Probá de nuevo en unos minutos.');
			}
			Utilities.sleep(3000 * attempt);
		}
	}
}

/**
 * A call to GitHub's API for the repository. Returns the answer, or nothing when the answer's
 * status is one of `allowed` (an expected refusal); throws on any other error.
 */
function github(method, path, body, allowed = [], accept = 'application/vnd.github+json') {
	const settings = PropertiesService.getScriptProperties();
	const token = settings.getProperty('GITHUB_TOKEN');
	if (!token)
		throw new Friendly('falta conectar la hoja con GitHub (menú Web, Conectar con GitHub).');
	const options = {
		method,
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: accept,
			'X-GitHub-Api-Version': '2022-11-28'
		},
		muteHttpExceptions: true
	};
	if (body) {
		options.contentType = 'application/json';
		options.payload = JSON.stringify(body);
	}
	const response = reachGitHub(`https://api.github.com/repos/${REPO}/${path}`, options);
	const status = response.getResponseCode();
	const headers = response.getHeaders();
	const expires =
		headers['github-authentication-token-expiration'] ||
		headers['GitHub-Authentication-Token-Expiration'];
	if (expires) settings.setProperty('tokenExpires', expires);
	if (status === 401)
		throw new Friendly('el permiso de GitHub venció o no sirve: pedile a Ale uno nuevo.');
	if (allowed.includes(status)) return null;
	if (status >= 300)
		throw new Error(
			`GitHub ${method} ${path}: ${status} ${response.getContentText().slice(0, 500)}`
		);
	const text = response.getContentText();
	return accept.includes('raw') ? text : JSON.parse(text || 'null');
}

/** A warning when the GitHub token runs out within a month. */
function tokenNotes() {
	const expires = PropertiesService.getScriptProperties().getProperty('tokenExpires');
	const date = expires ? new Date(expires.replace(' UTC', 'Z').replace(' ', 'T')) : null;
	if (!date || Number.isNaN(date.getTime())) return [];
	const days = Math.floor((date.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
	return days <= 30
		? [`El permiso de GitHub vence en ${Math.max(days, 0)} días: pedile a Ale uno nuevo.`]
		: [];
}

/**
 * Five minutes after a commit: says whether the deploy published it, and if not, why. Asks
 * again every three minutes while the deploy is still running, for about forty minutes.
 */
function checkDeploy() {
	for (const trigger of ScriptApp.getProjectTriggers()) {
		if (trigger.getHandlerFunction() === 'checkDeploy') ScriptApp.deleteTrigger(trigger);
	}
	const settings = PropertiesService.getScriptProperties();
	const sha = settings.getProperty('deploying');
	if (!sha) return;
	const checks = Number(settings.getProperty('deployChecks') || 0) + 1;
	settings.setProperty('deployChecks', String(checks));
	try {
		const run = github('GET', `actions/runs?head_sha=${sha}&event=push`).workflow_runs[0];
		if (!run || run.status !== 'completed') {
			if (checks < 12) {
				ScriptApp.newTrigger('checkDeploy')
					.timeBased()
					.after(3 * 60 * 1000)
					.create();
				return;
			}
			settings.deleteProperty('deploying');
			show({
				phase: 'slow',
				state: 'La web todavía no terminó de publicarse. Ale puede mirarlo en GitHub.'
			});
			return;
		}
		settings.deleteProperty('deploying');
		if (run.conclusion === 'success') {
			show({ phase: 'done', state: 'Listo: ya está en la web.' });
			return;
		}
		show({
			phase: 'failed',
			state: `No se publicó. La web sigue como estaba y Ale recibió un aviso de GitHub.${failureOf(sha)}`
		});
	} catch (error) {
		console.error(error);
	}
}

/** What the deploy said went wrong, from the errors it marked, if any. */
function failureOf(sha) {
	const runs = github('GET', `commits/${sha}/check-runs`).check_runs;
	const failed = runs.filter((run) => run.conclusion === 'failure');
	const messages = failed.flatMap((run) =>
		github('GET', `check-runs/${run.id}/annotations`)
			.filter((annotation) => annotation.annotation_level === 'failure')
			.map((annotation) => annotation.message)
	);
	const useful = messages.filter((message) => !/exit code|Process completed/i.test(message));
	return useful.length > 0 ? ` Dice: ${useful.slice(0, 3).join(' · ')}` : '';
}
