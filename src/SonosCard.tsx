
import { useEffect, useState } from 'react';
import { Music, RefreshCw, Volume2, Pause, Play, Tv } from 'lucide-react';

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

export default function SonosCard() {
  const [data, setData] = useState<SonosData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadSonos = async () => {
    try {
      const response = await fetch(
        'https://family-dashboard.ulrikh87.workers.dev/api/sonos/status'
      );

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

  useEffect(() => {
    loadSonos();

    const timer = window.setInterval(loadSonos, 30000);

    return () => window.clearInterval(timer);
  }, []);

  const groups = data?.households?.flatMap(
    household => household.groups
  ) ?? [];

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
            const volume = group.groupVolume?.data?.volume;
            const playing =
              group.playbackState === 'PLAYBACK_STATE_PLAYING';

            const isTv =
              metadata?.container?.type === 'linein.homeTheater.hdmi';

            return (
              <div className="sonos-room" key={group.id}>
                <div className="sonos-room-top">
                  <div className="sonos-room-name">
                    {isTv ? <Tv size={15} /> : <Music size={15} />}
                    <strong>{group.name}</strong>
                  </div>

                  <span className="sonos-state">
                    {playing ? (
                      <><Play size={11} /> Afspiller</>
                    ) : (
                      <><Pause size={11} /> Pauset</>
                    )}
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

                <div className="sonos-volume">
                  <Volume2 size={13} />
                  <div className="sonos-volume-bar">
                    <i
                      style={{
                        width: `${Math.max(0, Math.min(100, volume ?? 0))}%`,
                      }}
                    />
                  </div>
                  <small>
                    {volume ?? '–'}%
                    {group.groupVolume?.data?.muted ? ' · Lydløs' : ''}
                  </small>
                </div>
              </div>
            );
          })}
        </>
      )}
    </article>
  );
}
