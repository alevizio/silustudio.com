<script lang="ts">
	import { isUnderway, type PublishStatus } from '#lib/content/publisher-client.ts';
	import { pageHref } from '#lib/i18n/href.ts';
	import { cn } from '#lib/utils/cn.ts';
	import LinkButton from './link-button.svelte';

	interface Props {
		/** The tab "Publicar" of the sheet, as its script answered. */
		status: PublishStatus;
		class?: string;
	}

	let { status, class: className }: Props = $props();

	/** Spanish only: the page is a tool of the artists, not a page for visitors. */
	const WORDS = {
		never: 'Todavía no se publicó nada desde la hoja.',
		when: 'Última vez',
		changed: 'Qué cambió',
		problems: 'Para revisar',
		works: 'Ver las obras'
	};
</script>

<!--
	How the last publication went, in the sheet's own words: what it says, when, what changed and
	which rows to fix. Only what it says is announced as it changes; the rest is read on demand.
-->
<div class={cn('flex flex-col gap-6 border-t border-line pt-6', className)}>
	<div class="flex flex-col gap-2">
		<p role="status" class="font-serif text-lead text-pretty text-ink">
			{#if isUnderway(status.phase)}
				<span
					aria-hidden="true"
					class="mr-2 inline-block size-2 rounded-full bg-sand-deep align-middle motion-safe:animate-pulse"
				></span>
			{/if}
			{status.state || WORDS.never}
		</p>
		{#if status.when}
			<p class="text-label text-ink-soft uppercase">{WORDS.when} · {status.when}</p>
		{/if}
	</div>
	{#if status.changed}
		<section aria-labelledby="publish-changed" class="flex flex-col gap-2">
			<h2 id="publish-changed" class="text-label text-ink-soft uppercase">{WORDS.changed}</h2>
			<p class="text-prose text-pretty">{status.changed}</p>
		</section>
	{/if}
	{#if status.problems.length > 0}
		<section aria-labelledby="publish-problems" class="flex flex-col gap-2">
			<h2 id="publish-problems" class="text-label text-ink-soft uppercase">{WORDS.problems}</h2>
			<ul class="flex list-disc flex-col gap-2 pl-5 text-prose text-pretty">
				{#each status.problems as problem, index (index)}
					<li>{problem}</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if status.phase === 'done'}
		<LinkButton href={pageHref('es', 'works')} variant="text" class="self-start">
			{WORDS.works}
		</LinkButton>
	{/if}
</div>
