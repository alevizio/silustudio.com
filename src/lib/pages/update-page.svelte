<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { SOLID_BUTTON } from '#lib/components/link-button.svelte';
	import PublishStatus from '#lib/components/publish-status.svelte';
	import {
		askPublisher,
		isUnderway,
		type PublisherAnswer,
		type PublisherProblem,
		type PublishStatus as Status
	} from '#lib/content/publisher-client.ts';
	import { cn } from '#lib/utils/cn.ts';

	interface Props {
		/** The sheet's script as a web app (SITE.publisherUrl). Empty while it is not deployed. */
		url: string;
		class?: string;
	}

	let { url, class: className }: Props = $props();

	/**
	 * The button on top of the sheet opens the page with this in its address, and the page then
	 * publishes at once, so the artists publish from the sheet in one go (Ale, 21 Dec 2026).
	 */
	const FROM_SHEET = 'publicar';

	/** How often the page asks how it goes: while the sheet is read, and while the site publishes. */
	const ASK_EVERY_MS = { reading: 4000, publishing: 15000 };

	/** Spanish only: the page is a tool of the artists, not a page for visitors. */
	const WORDS = {
		title: 'Actualizar la web',
		lead: 'Escribí los cambios en la hoja «Silu Obras». Después tocá «Actualizar la web»: en unos 5 minutos están en la web.',
		publish: 'Actualizar la web',
		publishing: 'Publicando…',
		notConnected: 'Esta página todavía no está conectada con la hoja. Avisale a Ale.',
		problems: {
			offline: 'No hay conexión con la hoja. Revisá internet y probá de nuevo.',
			unavailable:
				'La hoja no contestó. Probá de nuevo en un rato, y si sigue igual, avisale a Ale.'
		} satisfies Record<PublisherProblem, string>
	};

	let sending = $state(false);
	let status = $state<Status | null>(null);
	let problem = $state<PublisherProblem | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const underway = $derived(sending || (status !== null && isUnderway(status.phase)));

	const take = (answer: PublisherAnswer): void => {
		if (answer.ok) {
			status = answer.status;
			problem = null;
		} else {
			problem = answer.problem;
		}
	};

	/** Asks how it goes until the sheet has published, or something stops it. */
	const follow = (): void => {
		clearTimeout(timer);
		if (problem || !underway) return;
		timer = setTimeout(
			async () => {
				const answer = await askPublisher(url, 'status');
				// The answer to the button itself says more than one that crossed it.
				if (!sending || answer.ok) take(answer);
				follow();
			},
			sending ? ASK_EVERY_MS.reading : ASK_EVERY_MS.publishing
		);
	};

	const publish = async (): Promise<void> => {
		// While the site publishes, the button still works: a change made meanwhile goes out too.
		if (sending) return;
		sending = true;
		problem = null;
		follow();
		const answer = await askPublisher(url, 'publish');
		sending = false;
		take(answer);
		follow();
	};

	const press = (event: SubmitEvent): void => {
		event.preventDefault();
		void publish();
	};

	onMount(() => {
		const address = new URL(window.location.href);
		if (!url || !address.searchParams.has(FROM_SHEET)) return;
		// Once: reloading the page, or coming back to it, does not publish again.
		address.searchParams.delete(FROM_SHEET);
		window.history.replaceState(window.history.state, '', address);
		void publish();
	});

	onDestroy(() => clearTimeout(timer));
</script>

<svelte:head>
	<title>{WORDS.title} · Silu</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<!--
	Where the artists publish what they wrote in the Google Sheet "Silu Obras": one button, with no
	password (Ale, 21 Dec 2026), since all it can do is publish what the sheet already says. The
	sheet's script reads the sheet, brings the photos and publishes, and this page shows what the
	sheet's tab "Publicar" says, until the site is published.
-->
<section
	class={cn(
		'mx-auto flex max-w-prose flex-col gap-10 px-gutter pt-10 pb-section md:pt-16',
		className
	)}
>
	<div class="flex flex-col gap-4">
		<h1 class="font-serif text-page font-light text-heading">{WORDS.title}</h1>
		<p class="font-serif text-lead text-pretty text-ink-soft">{WORDS.lead}</p>
	</div>

	{#if url}
		<form onsubmit={press} class="flex flex-col gap-4">
			<button
				type="submit"
				disabled={sending}
				class={cn(
					SOLID_BUTTON,
					'inline-flex items-center self-start text-label uppercase transition-colors disabled:cursor-wait disabled:opacity-70'
				)}
			>
				{sending ? WORDS.publishing : WORDS.publish}
			</button>
			{#if problem}
				<p role="alert" class="text-prose text-pretty text-ink">
					{WORDS.problems[problem]}
				</p>
			{/if}
		</form>
		{#if status}
			<PublishStatus {status} />
		{/if}
	{:else}
		<p role="status" class="text-prose text-pretty text-ink">{WORDS.notConnected}</p>
	{/if}
</section>
