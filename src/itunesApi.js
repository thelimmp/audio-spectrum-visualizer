import { dedupeTracks, upgradeArtworkUrl } from './dsp.js';

export async function searchTracks(query, limit = 24) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = await res.json();
  return (data.results || [])
    .filter((t) => Boolean(t.previewUrl))
    .map((t) => ({
      id: `itunes-${t.trackId}`,
      title: t.trackName || 'Sin título',
      artist: t.artistName || 'Desconocido',
      album: t.collectionName || '',
      preview: t.previewUrl,
      genre: t.primaryGenreName || '',
      artwork: upgradeArtworkUrl(t.artworkUrl100 || ''),
      source: 'itunes',
    }));
}

export async function fetchRelatedTracks(artist, genre, limit = 16) {
  let tracks = await searchTracks(artist, limit);
  if (tracks.length < 6 && genre) {
    const genreTracks = await searchTracks(genre, limit);
    tracks = dedupeTracks([...tracks, ...genreTracks]).slice(0, limit);
  }
  return tracks;
}
