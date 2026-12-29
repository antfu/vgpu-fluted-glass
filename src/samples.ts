import type { SamplePhoto } from './types'

function unsplashUrl(photoId: string, width: number): string {
  return `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=${width}&q=85`
}

export const SAMPLE_PHOTOS: readonly SamplePhoto[] = [
  {
    id: 'pale-sakura',
    label: 'Pale Sakura',
    url: unsplashUrl('photo-1553589656-66c9c6b8f285', 1400),
    thumbnailUrl: unsplashUrl('photo-1553589656-66c9c6b8f285', 320),
    photographer: 'Zane Lee',
    unsplashUrl: 'https://unsplash.com/photos/iru3lemAGKU',
  },
  {
    id: 'rose-tide',
    label: 'Rose Tide',
    url: unsplashUrl('photo-1559827260-dc66d52bef19', 1600),
    thumbnailUrl: unsplashUrl('photo-1559827260-dc66d52bef19', 320),
    photographer: 'Silas Baisch',
    unsplashUrl: 'https://unsplash.com/photos/ceITO2rlDgc',
  },
  {
    id: 'eustoma-study',
    label: 'Eustoma Study',
    url: unsplashUrl('photo-1636057121740-059a805a4835', 1600),
    thumbnailUrl: unsplashUrl('photo-1636057121740-059a805a4835', 320),
    photographer: 'Earl Wilcox',
    unsplashUrl: 'https://unsplash.com/photos/MlqQqXd6vKs',
  },
  {
    id: 'optical-stripes',
    label: 'Optical Stripes',
    url: unsplashUrl('photo-1529432337323-223e988a90fb', 1400),
    thumbnailUrl: unsplashUrl('photo-1529432337323-223e988a90fb', 320),
    photographer: 'Liane',
    unsplashUrl: 'https://unsplash.com/photos/tHHoR5oJyY4',
  },
  {
    id: 'liquid-pastel',
    label: 'Liquid Pastel',
    url: unsplashUrl('photo-1565638427888-268b7714225e', 1600),
    thumbnailUrl: unsplashUrl('photo-1565638427888-268b7714225e', 320),
    photographer: 'Pawel Czerwinski',
    unsplashUrl: 'https://unsplash.com/photos/Hu6kULsI5dM',
  },
  {
    id: 'ultraviolet-wave',
    label: 'Ultraviolet Wave',
    url: unsplashUrl('photo-1618556450991-2f1af64e8191', 1600),
    thumbnailUrl: unsplashUrl('photo-1618556450991-2f1af64e8191', 320),
    photographer: 'Milad Fakurian',
    unsplashUrl: 'https://unsplash.com/photos/dQDDMWgvotg',
  },
]
