/*
 * The page /actualizar talks to the script of the Google Sheet "Silu Obras"
 * (tools/sheet-publisher, `doPost`). It sends `{ action, password }` as plain text, so the
 * browser sends it straight away instead of first asking the script's server for permission,
 * which Apps Script cannot answer. The script answers with the tab "Publicar" of the sheet.
 */

/** Where a publication is. `idle` until the sheet first publishes. */
export const PHASES = [
	'idle',
	'working',
	'deploying',
	'done',
	'unchanged',
	'failed',
	'slow'
] as const;
export type Phase = (typeof PHASES)[number];

/** The tab "Publicar": the phase, what it says, when, what changed and what to fix. */
export interface PublishStatus {
	phase: Phase;
	state: string;
	when: string;
	changed: string;
	problems: string[];
}

/** Why the page could not get an answer: a wrong password, no connection, or anything else. */
export type PublisherProblem = 'password' | 'offline' | 'unavailable';

export type PublisherAnswer =
	{ ok: true; status: PublishStatus } | { ok: false; problem: PublisherProblem };

/** Whether the sheet is still at it, so the page keeps asking how it goes. */
export const isUnderway = (phase: Phase): boolean => phase === 'working' || phase === 'deploying';

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The script's answer, checked. Anything it does not expect counts as the script being unavailable. */
export const readAnswer = (body: unknown): PublisherAnswer => {
	if (typeof body !== 'object' || body === null) return { ok: false, problem: 'unavailable' };
	const answer = new Map<string, unknown>(Object.entries(body));
	if (answer.get('ok') === false && answer.get('error') === 'password') {
		return { ok: false, problem: 'password' };
	}
	if (answer.get('ok') !== true) return { ok: false, problem: 'unavailable' };
	const problems = answer.get('problems');
	return {
		ok: true,
		status: {
			phase: PHASES.find((phase) => phase === answer.get('phase')) ?? 'idle',
			state: textOf(answer.get('state')),
			when: textOf(answer.get('when')),
			changed: textOf(answer.get('changed')),
			problems: Array.isArray(problems)
				? problems.filter((line): line is string => typeof line === 'string')
				: []
		}
	};
};

/** Asks the sheet's script to publish, or only how the last publication went. */
export const askPublisher = async (
	url: string,
	action: 'publish' | 'status',
	password: string
): Promise<PublisherAnswer> => {
	let response: Response;
	try {
		response = await fetch(url, { method: 'POST', body: JSON.stringify({ action, password }) });
	} catch {
		return { ok: false, problem: 'offline' };
	}
	if (!response.ok) return { ok: false, problem: 'unavailable' };
	try {
		return readAnswer(await response.json());
	} catch {
		// Apps Script answers with a page of its own, not JSON, when the script fails to run.
		return { ok: false, problem: 'unavailable' };
	}
};
