<script lang="ts">
	import { onDestroy } from 'svelte';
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

	/** How often the page asks how it goes: while the sheet is read, and while the site publishes. */
	const ASK_EVERY_MS = { reading: 4000, publishing: 15000 };

	/** Spanish only: the page is a tool of the artists, not a page for visitors. */
	const WORDS = {
		title: 'Actualizar la web',
		lead: 'Escribí los cambios en la hoja «Silu Obras». Después tocá «Actualizar la web»: en unos 20 minutos están en la web.',
		password: 'Contraseña',
		publish: 'Actualizar la web',
		publishing: 'Publicando…',
		notConnected: 'Esta página todavía no está conectada con la hoja. Avisale a Ale.',
		problems: {
			password: 'Esa no es la contraseña de esta página.',
			offline: 'No hay conexión con la hoja. Revisá internet y probá de nuevo.',
			unavailable:
				'La hoja no contestó. Probá de nuevo en un rato, y si sigue igual, avisale a Ale.'
		} satisfies Record<PublisherProblem, string>
	};

	let password = $state('');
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
				const answer = await askPublisher(url, 'status', password);
				// The answer to the button itself says more than one that crossed it.
				if (!sending || answer.ok) take(answer);
				follow();
			},
			sending ? ASK_EVERY_MS.reading : ASK_EVERY_MS.publishing
		);
	};

	const publish = async (event: SubmitEvent): Promise<void> => {
		event.preventDefault();
		// While the site publishes, the button still works: a change made meanwhile goes out too.
		if (sending) return;
		sending = true;
		problem = null;
		follow();
		const answer = await askPublisher(url, 'publish', password);
		sending = false;
		take(answer);
		follow();
	};

	onDestroy(() => clearTimeout(timer));
</script>

<svelte:head>
	<title>{WORDS.title} · Silu</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<!--
	Where the artists publish what they wrote in the Google Sheet "Silu Obras": a password and one
	button. The sheet's script reads the sheet, brings the photos and publishes, and this page
	shows what the sheet's tab "Publicar" says, until the site is published. The password is
	remembered by the browser like any other, never by the page.
-->
<section
	class={cn(
		'mx-auto flex max-w-prose flex-col gap-10 px-gutter pt-10 pb-section md:pt-16',
		className
	)}
>
	<div class="flex flex-col gap-4">
		<h1 class="font-serif text-display font-light">{WORDS.title}</h1>
		<p class="font-serif text-lead text-pretty text-ink-soft">{WORDS.lead}</p>
	</div>

	{#if url}
		<form onsubmit={publish} class="flex flex-col gap-4">
			<!-- Lets the browser keep the password under a name. -->
			<input hidden type="text" name="username" autocomplete="username" value="silu" />
			<label for="update-password" class="text-label text-ink-soft uppercase">
				{WORDS.password}
			</label>
			<input
				id="update-password"
				name="password"
				type="password"
				autocomplete="current-password"
				required
				bind:value={password}
				aria-invalid={problem === 'password'}
				aria-describedby={problem ? 'update-problem' : undefined}
				class="min-h-12 border border-ink bg-wall px-4 text-prose text-ink"
			/>
			{#if problem}
				<p id="update-problem" role="alert" class="text-prose text-pretty text-ink">
					{WORDS.problems[problem]}
				</p>
			{/if}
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
		</form>
		{#if status}
			<PublishStatus {status} />
		{/if}
	{:else}
		<p role="status" class="text-prose text-pretty text-ink">{WORDS.notConnected}</p>
	{/if}
</section>
