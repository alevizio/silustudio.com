<script lang="ts">
	import { asset } from '$app/paths';
	import LinkButton from '#lib/components/link-button.svelte';
	import PhotoColumns from '#lib/components/photo-columns.svelte';
	import SectionHeading from '#lib/components/section-heading.svelte';
	import Seo from '#lib/components/seo.svelte';
	import WorksWall from '#lib/components/works-wall.svelte';
	import { IN_HOMES_PHOTOS, ORDERED_WORKS, UNTITLED_PHOTOS } from '#lib/content/images.ts';
	import { SITE } from '#lib/content/site.ts';
	import { copyFor, type Lang } from '#lib/i18n/index.ts';

	interface Props {
		lang: Lang;
	}

	let { lang }: Props = $props();

	/** The PDF catalog in each language, in static/. */
	const CATALOG_PDF = { es: asset('catalogo-silu.pdf'), en: asset('silu-catalog.pdf') };

	const copy = $derived(copyFor(lang).works);
</script>

<Seo {lang} page="works" />

<header
	class="mx-auto flex max-w-page flex-col items-start gap-8 px-gutter pt-6 pb-12 motion-safe:animate-arrive md:flex-row md:items-end md:justify-between md:pt-12 md:pb-16"
>
	<div>
		<h1 class="font-serif text-display font-light">{copy.title}</h1>
		<p class="max-w-prose pt-4 font-serif text-lead text-ink-soft">{copy.lead}</p>
	</div>
	<!-- The catalog is made from these same works (npm run catalog), so it never falls behind. -->
	<LinkButton href={CATALOG_PDF[lang]} download variant="line">{copy.catalog.pdf}</LinkButton>
</header>

<!--
	Every work hangs on this one wall: first those with full size photos, then those that only
	have the small photos cut from the old PDF catalog, which hang at their own size. The tiles
	bring their own space below.
-->
<WorksWall
	works={ORDERED_WORKS}
	{lang}
	label={copy.title}
	opensPage
	class="mx-auto max-w-page px-gutter pb-10 md:pb-14"
/>

<!-- What a work looks like once it has a home: on the walls of the people who bought one. -->
<section aria-labelledby="works-homes" class="mx-auto max-w-page px-gutter pb-section">
	<h2 id="works-homes" class="reveal pb-6 text-label text-ink-soft uppercase">
		{copy.homes.title}
	</h2>
	<PhotoColumns photos={IN_HOMES_PHOTOS} alts={copy.homes.alts} />
</section>

<section aria-labelledby="works-details" class="mx-auto max-w-page px-gutter pb-section">
	<h2 id="works-details" class="reveal pb-6 text-label text-ink-soft uppercase">
		{copy.details.title}
	</h2>
	<!--
		Two to a row from a small tablet up, one on a phone. A last photo alone in its row sits in
		the middle at the same size: half the row less half the gap.
	-->
	<div class="grid gap-3 sm:grid-cols-2 md:gap-6">
		{#each UNTITLED_PHOTOS as picture, index (index)}
			<!-- The cell is the grid's item: the photo inside it comes wrapped in a <picture>. -->
			<div
				class="reveal sm:last:odd:col-span-2 sm:last:odd:w-[calc(50%-0.375rem)] sm:last:odd:justify-self-center md:last:odd:w-[calc(50%-0.75rem)]"
			>
				<enhanced:img
					src={picture}
					alt={copy.details.alt}
					sizes="(min-width: 1280px) 37rem, (min-width: 640px) 46vw, 92vw"
					loading="lazy"
					class="h-auto w-full bg-plate"
				/>
			</div>
		{/each}
	</div>
</section>

<section
	aria-labelledby="works-enquiry"
	class="mx-auto flex max-w-page reveal flex-col items-start gap-6 px-gutter pb-section"
>
	<SectionHeading id="works-enquiry" title={copy.enquiry.title} />
	<p class="max-w-prose font-serif text-lead text-ink-soft">{copy.enquiry.text}</p>
	<div class="flex flex-wrap gap-3">
		<LinkButton href={SITE.whatsappUrl} external>{copy.enquiry.whatsapp}</LinkButton>
		<LinkButton href={`mailto:${SITE.email}`} variant="line">{copy.enquiry.email}</LinkButton>
	</div>
</section>
