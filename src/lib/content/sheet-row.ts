/** A work as one row of the Google Sheet "Silu Obras" gives it. works.sheet.ts holds them all. */
export interface SheetRow {
	/** The work's code: the last part of its address and the name of its photo folder. */
	code: string;
	/** Empty for a work that has no title yet. */
	title: string;
	medium: string;
	mediumEn: string;
	/** In Spanish. works.ts says the same in English. */
	dimensions: string;
	/** The tag, in the sheet's own words, or empty. */
	status: string;
	/** Whether the work is shown on the site, and in the PDF catalog. */
	onSite: boolean;
	inPdf: boolean;
}
