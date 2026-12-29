
import { useEffect, useState } from 'react';
import {
  Music,
  RefreshCw,
  Volume2,
  Pause,
  Play,
  Tv,
  SkipForward,
  Search,
  ExternalLink,
} from 'lucide-react';

type SonosGroup = {
  id: string;
  name: string;
  playbackState: string;
  playbackMetadata?: {
    data?: {
      container?: {
        name?: string;
        type?: string;
      };
      currentItem?: {
        track?: {
          name?: string;
          artist?: { name?: string };
          album?: { name?: string };
        };
      };
    };
  };
  groupVolume?: {
    data?: {
      volume?: number;
      muted?: boolean;
    };
  };
};

type SonosData = {
  connected: boolean;
  households?: {
    groups: SonosGroup[];
  }[];
};

type SpotifyResult = {
  id: string;
  name: string;
  type: string;
  uri: string;
  artist?: string;
  album?: string | null;
  image?: string | null;
  durationMs?: number;
  spotifyUrl?: string | null;
};

type SpotifyResults = {
  tracks: SpotifyResult[];
  artists: SpotifyResult[];
  albums: SpotifyResult[];
  playlists: SpotifyResult[];
};

const API = 'https://family-dashboard.ulrikh87.workers.dev';

export default function SonosCard() {
  const [data, setData] = useState<SonosData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [commandError, setCommandError] = useState('');
  const [busyGroup, setBusyGroup] = useState<string | null>(null);
  const [volumes, setVolumes] = useState<Record<string, number>>({});

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SpotifyResults | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');

  const loadSonos = async () => {
    try {
      const response = await fetch(`${API}/api/sonos/status`);

      if (!response.ok) throw new Error('Sonos kunne ikke hentes');

      const result: SonosData = await response.json();

      if (!result.connected) throw new Error('Sonos er ikke tilsluttet');

      setData(result);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const searchSpotify = async (event?: React.FormEvent) => {
    event?.preventDefault();

    const query = searchQuery.trim();
    if (!query) return;

    try {
      setSearchLoading(true);
      setSearchError('');
      setSearchResults(null);

      const response = await fetch(
        `${API}/api/spotify/search?q=${encodeURIComponent(query)}`
      );

      const result = await response.json();

      if (!response.ok || !result.connected) {
        throw new Error(result.error || 'Spotify-søgning fejlede');
      }

      setSearchResults(result.results);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Kunne ikke søge i Spotify'
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const sendCommand = async (
    groupId: string,
    action: 'play' | 'pause' | 'next' | 'volume',
    volume?: number
  ) => {
    try {
      setBusyGroup(groupId);
      setCommandError('');

      const response = await fetch(`${API}/api/sonos/control`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          groupId,
          action,
          ...(action === 'volume' ? { volume } : {}),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.sonosResponse?.globalError?.reason ||
          result.error ||
          `Sonos fejl (${response.status})`
        );
      }

      if (action === 'volume' && volume !== undefined) {
        setVolumes(old => ({ ...old, [groupId]: volume }));
      }

      await loadSonos();
    } catch (err) {
      setCommandError(
        err instanceof Error ? err.message : 'Kunne ikke styre Sonos'
      );
    } finally {
      setBusyGroup(null);
    }
  };

  useEffect(() => {
    loadSonos();

    const timer = window.setInterval(loadSonos, 30000);

    return () => window.clearInterval(timer);
  }, []);

  const groups = data?.households?.flatMap(
    household => household.groups
  ) ?? [];

  const resultSections = [
    { title: 'Numre', items: searchResults?.tracks ?? [] },
    { title: 'Kunstnere', items: searchResults?.artists ?? [] },
    { title: 'Albums', items: searchResults?.albums ?? [] },
    { title: 'Playlister', items: searchResults?.playlists ?? [] },
  ];

  const formatDuration = (ms?: number) => {
    if (!ms) return '';
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  };

  return (
    <article className="card sonos-card">
      <div className="sonos-heading">
        <h3>
          <Music />
          Sonos
        </h3>

        <button
          className="sonos-refresh"
          onClick={loadSonos}
          aria-label="Opdater Sonos"
        >
          <RefreshCw size={15} />
        </button>
      </div>

      {loading && !data && <p>Henter Sonos…</p>}

      {error && !data && (
        <p>Sonos-data er midlertidigt utilgængelige.</p>
      )}

      {commandError && (
        <p className="sonos-error">{commandError}</p>
      )}

      {data && (
        <>
          <div className="sonos-summary">
            <strong>{groups.length} rum</strong>
            <small>
              {groups.filter(g =>
                g.playbackState === 'PLAYBACK_STATE_PLAYING'
              ).length} afspiller
            </small>
          </div>

          {groups.map(group => {
            const metadata = group.playbackMetadata?.data;
            const track = metadata?.currentItem?.track;
            const serverVolume = group.groupVolume?.data?.volume ?? 0;
            const volume = volumes[group.id] ?? serverVolume;
            const playing =
              group.playbackState === 'PLAYBACK_STATE_PLAYING';
            const isTv =
              metadata?.container?.type === 'linein.homeTheater.hdmi';
            const busy = busyGroup === group.id;

            return (
              <div className="sonos-room" key={group.id}>
                <div className="sonos-room-top">
                  <div className="sonos-room-name">
                    {isTv ? <Tv size={15} /> : <Music size={15} />}
                    <strong>{group.name}</strong>
                  </div>

                  <span className="sonos-state">
                    {playing ? 'Afspiller' : 'Pauset'}
                  </span>
                </div>

                <div className="sonos-track">
                  {track?.name ? (
                    <>
                      <strong>{track.name}</strong>
                      <small>
                        {track.artist?.name || 'Ukendt kunstner'}
                        {track.album?.name
                          ? ` · ${track.album.name}`
                          : ''}
                      </small>
                    </>
                  ) : (
                    <>
                      <strong>
                        {metadata?.container?.name || 'Ingen musik'}
                      </strong>
                      <small>
                        {isTv
                          ? 'TV-lyd via HDMI'
                          : 'Ingen aktuelle musikoplysninger'}
                      </small>
                    </>
                  )}
                </div>

                <div className="sonos-controls">
                  <button
                    onClick={() =>
                      sendCommand(group.id, playing ? 'pause' : 'play')
                    }
                    disabled={busy}
                    aria-label={playing ? 'Pause' : 'Afspil'}
                  >
                    {playing
                      ? <Pause size={17} />
                      : <Play size={17} />}
                  </button>

                  {!isTv && (
                    <button
                      onClick={() => sendCommand(group.id, 'next')}
                      disabled={busy}
                      aria-label="Næste nummer"
                    >
                      <SkipForward size={17} />
                    </button>
                  )}
                </div>

                <div className="sonos-volume">
                  <Volume2 size={13} />

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={volume}
                    disabled={busy}
                    aria-label={`Lydstyrke ${group.name}`}
                    onChange={event =>
                      setVolumes(old => ({
                        ...old,
                        [group.id]: Number(event.target.value),
                      }))
                    }
                    onPointerUp={event =>
                      sendCommand(
                        group.id,
                        'volume',
                        Number(event.currentTarget.value)
                      )
                    }
                    onKeyUp={event => {
                      if (
                        ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(
                          event.key
                        )
                      ) {
                        sendCommand(
                          group.id,
                          'volume',
                          Number(event.currentTarget.value)
                        );
                      }
                    }}
                  />

                  <small>{volume}%</small>
                </div>
              </div>
            );
          })}
        </>
      )}

      <div className="sonos-search">
        <div className="sonos-search-heading">
          <h3>
            <Search size={15} />
            Søg i Spotify
          </h3>
        </div>

        <form className="sonos-search-form" onSubmit={searchSpotify}>
          <input
            type="search"
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            placeholder="Søg efter musik, kunstner eller album…"
            aria-label="Søg i Spotify"
          />

          <button type="submit" disabled={searchLoading || !searchQuery.trim()}>
            {searchLoading
              ? <RefreshCw size={16} className="spinning" />
              : <Search size={16} />}
          </button>
        </form>

        {searchError && (
          <p className="sonos-error">{searchError}</p>
        )}

        {searchLoading && (
          <p className="sonos-search-status">Søger i Spotify…</p>
        )}

        {searchResults && (
          <div className="sonos-search-results">
            {resultSections.map(section => (
              section.items.length > 0 && (
                <section key={section.title}>
                  <h4>{section.title}</h4>

                  {section.items.map(item => (
                    <a
                      className="sonos-search-result"
                      key={`${item.type}-${item.id}`}
                      href={item.spotifyUrl || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.image ? (
                        <img src={item.image} alt="" />
                      ) : (
                        <div className="sonos-search-placeholder">
                          <Music size={18} />
                        </div>
                      )}

                      <span className="sonos-search-info">
                        <strong>{item.name}</strong>
                        <small>
                          {item.artist || item.album || item.type}
                          {item.durationMs
                            ? ` · ${formatDuration(item.durationMs)}`
                            : ''}
                        </small>
                      </span>

                      <ExternalLink size={14} />
                    </a>
                  ))}
                </section>
              )
            ))}

            {!resultSections.some(section => section.items.length > 0) && (
              <p>Ingen resultater fundet.</p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
