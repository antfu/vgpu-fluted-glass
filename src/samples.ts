import type { SamplePhoto } from './types'

function unsplashUrl(photoId: string, width: number): string {
  return `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=${width}&q=85`
}

/**
 * Curated Unsplash photography selected for serene natural light, soft depth of field,
 * and rich tonal gradients that refract expressively through fluted and textured glass.
 */
export const SAMPLE_PHOTOS: readonly SamplePhoto[] = [
  {
    id: 'pale-sakura',
    label: 'Pale Sakura',
    url: unsplashUrl('photo-1553589656-66c9c6b8f285', 1400),
    thumbnailUrl: unsplashUrl('photo-1553589656-66c9c6b8f285', 160),
    photographer: 'Zane Lee',
    unsplashUrl: 'https://unsplash.com/photos/selective-focus-photography-of-blooming-pink-flower-iru3lemAGKU',
  },
  {
    id: 'morning-curtain',
    label: 'Morning Curtain',
    url: unsplashUrl('photo-1544551950-db18acf4c5be', 1400),
    thumbnailUrl: unsplashUrl('photo-1544551950-db18acf4c5be', 160),
    photographer: 'Kelly Sikkema',
    unsplashUrl: 'https://unsplash.com/photos/beige-curtain-yFUB1riRdA8',
  },
  {
    id: 'rose-plaster',
    label: 'Rose Plaster',
    url: unsplashUrl('photo-1517573938235-1631688adae8', 1400),
    thumbnailUrl: unsplashUrl('photo-1517573938235-1631688adae8', 160),
    photographer: 'Annie Spratt',
    unsplashUrl: 'https://unsplash.com/photos/grey-brick-roof-beside-beige-wall-n6i81XdZAO4',
  },
  {
    id: 'elderflower-jar',
    label: 'Elderflower Jar',
    url: unsplashUrl('photo-1633933108592-8efcf681806d', 1400),
    thumbnailUrl: unsplashUrl('photo-1633933108592-8efcf681806d', 160),
    photographer: 'Svitlana',
    unsplashUrl: 'https://unsplash.com/photos/a-person-sprinkling-flowers-into-a-jar-of-water-M2ooPEqSE-k',
  },
  {
    id: 'meadow-bokeh',
    label: 'Meadow Bokeh',
    url: unsplashUrl('photo-1716312747931-e6fa105c3e1c', 1400),
    thumbnailUrl: unsplashUrl('photo-1716312747931-e6fa105c3e1c', 160),
    photographer: 'Liana S',
    unsplashUrl: 'https://unsplash.com/photos/a-close-up-of-a-plant-with-a-blurry-background-FeJvPoDiQsw',
  },
  {
    id: 'morning-steam',
    label: 'Morning Steam',
    url: unsplashUrl('photo-1454438992604-4a8e59768a5a', 1400),
    thumbnailUrl: unsplashUrl('photo-1454438992604-4a8e59768a5a', 160),
    photographer: 'Ioann-Mark Kuznietsov',
    unsplashUrl: 'https://unsplash.com/photos/black-ceramic-teacup-on-table-_S6eV1Uz5A8',
  },
]
