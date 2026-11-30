<script lang="ts">
	import type { Picture } from 'vite-imagetools';
	import { cn } from '#lib/utils/cn.ts';

	interface Props {
		/** In threes: a square photo, a tall one and a wide one. A last, unfinished three is left out. */
		photos: readonly Picture[];
		/** What each photo shows, in the same order as `photos`. */
		alts: readonly string[];
		/**
		 * Where each photo leads, in the same order: the page of the work it shows, or the works
		 * page, and the name of that place, which screen readers say after the photo.
		 */
		links: readonly { href: string; label: string }[];
		class?: string;
	}

	let { photos, alts, links, class: className }: Props = $props();

	interface Placed {
		picture: Picture;
		alt: string;
		link: { href: string; label: string };
	}

	const SIZES = '(min-width: 1280px) 18rem, (min-width: 768px) 23vw, 46vw';
	/** A photo comes a hair closer under the pointer, as on the wall of works. */
	const CLOSER =
		'transition-transform duration-700 ease-settle motion-safe:group-hover:scale-102 motion-safe:group-focus-visible:scale-102';

	const trios = $derived(
		Array.from({ length: Math.floor(photos.length / 3) }, (_, trio) => {
			const [square, tall, wide] = [0, 1, 2].map((place): Placed => ({
				picture: photos[trio * 3 + place],
				alt: alts[trio * 3 + place] ?? '',
				link: links[trio * 3 + place] ?? { href: '', label: '' }
			}));
			const row = Math.floor(trio / 2);
			return {
				square,
				tall,
				wide,
				turnedOnPhone: trio % 2 === 1,
				// Two threes to a row, and each row starts the other way from the one above.
				turnedOnWide: (trio + row) % 2 === 1
			};
		})
	);
</script>

<!--
	Works in the rooms they hang in, laid out as Lucila sketched it (23 Nov 2026): a square photo
	over a wide one, beside a tall one as high as both. Every other three turns the other way.
	On a phone the threes come one under the other; on a wider screen two sit side by side, and
	each row starts the other way from the one above, so tall photos never stack in a column.
	The square and wide photos keep their shape. The tall one fills the height beside them,
	which takes a little of its ceiling and floor. Each photo opens the work it shows.
-->
{#snippet photo(placed: Placed, frame: string, shape: string)}
	<a href={placed.link.href} class={cn('group block reveal overflow-hidden', frame)}>
		<enhanced:img
			src={placed.picture}
			alt={placed.alt}
			sizes={SIZES}
			loading="lazy"
			class={cn(shape, CLOSER)}
		/>
		<span class="sr-only">{placed.link.label}</span>
	</a>
{/snippet}

<div class={cn('grid gap-3 md:grid-cols-2 md:gap-6', className)}>
	{#each trios as trio, index (index)}
		<div class="grid grid-cols-2 gap-3 md:gap-6">
			<div
				class={[
					'flex flex-col gap-3 md:gap-6',
					trio.turnedOnPhone && 'order-last',
					trio.turnedOnWide ? 'md:order-last' : 'md:order-none'
				]}
			>
				{@render photo(trio.square, '', 'aspect-square h-auto w-full object-cover')}
				{@render photo(trio.wide, 'reveal-after-1', 'aspect-room h-auto w-full object-cover')}
			</div>
			{@render photo(
				trio.tall,
				'relative reveal-after-1',
				'absolute inset-0 size-full object-cover'
			)}
		</div>
	{/each}
</div>
