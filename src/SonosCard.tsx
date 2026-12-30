import { useEffect, useState } from 'react';
import {
  Music,
  RefreshCw,
  Volume2,
  Pause,
  Play,
  Tv,
  SkipBack,
  SkipForward,
  Users,
  Check,
  ChevronDown,
} from 'lucide-react';

type SonosPlayer = {
  id: string;
  name: string;
  icon?: string;
};

type SonosGroup = {
  id: string;
  name: string;
  playerIds?: string[];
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

type SonosHousehold = {
  id: string;
  groups: SonosGroup[];
  players?: SonosPlayer[];
};

type SonosData = {
  connected: boolean;
  households?: SonosHousehold[];
};

const API = 'https://family-dashboard.ulrikh87.workers.dev';

export default function SonosCard() {
  const [data, setData] = useState<SonosData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [commandError, setCommandError] = useState('');
  const [busyGroup, setBusyGroup] = useState<string | null>(null);
  const [volumes, setVolumes] = useState<Record<string, number>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [selectionInitialized, setSelectionInitialized] = useState(false);
  const [grouping, setGrouping] = useState(false);

  const loadSonos = async () => {
    try {
      const response = await fetch(`${API}/api/sonos/status`);

      if (!response.ok) throw new Error('Sonos kunne ikke hentes');

      const result: SonosData = await response.json();

      if (!result.connected) throw new Error('Sonos er ikke tilsluttet');

      setData(result);
      setError(false);

      const players = result.households?.[0]?.players ?? [];

      if (!selectionInitialized && players.length > 0) {
        setSelectedPlayers(players.map(player => player.id));
        setSelectionInitialized(true);
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const sendCommand = async (
    groupId: string,
    action: 'play' | 'pause' | 'previous' | 'next' | 'volume',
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

  const togglePlayer = (playerId: string) => {
    setSelectedPlayers(old =>
      old.includes(playerId)
        ? old.filter(id => id !== playerId)
        : [...old, playerId]
    );
  };

  const createGroup = async () => {
    const household = data?.households?.[0];

    if (!household || selectedPlayers.length < 2) return;

    try {
      setGrouping(true);
      setCommandError('');

      const playingGroup = household.groups.find(group =>
        group.playbackState === 'PLAYBACK_STATE_PLAYING' &&
        group.playerIds?.some(id => selectedPlayers.includes(id))
      );

      const response = await fetch(`${API}/api/sonos/group`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          householdId: household.id,
          playerIds: selectedPlayers,
          ...(playingGroup
            ? { musicContextGroupId: playingGroup.id }
            : {}),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.sonosResponse?.globalError?.reason ||
          result.error ||
          `Kunne ikke samle rummene (${response.status})`
        );
      }

      setPickerOpen(false);
      await loadSonos();
    } catch (err) {
      setCommandError(
        err instanceof Error ? err.message : 'Kunne ikke samle rummene'
      );
    } finally {
      setGrouping(false);
    }
  };

  useEffect(() => {
    loadSonos();

    const timer = window.setInterval(loadSonos, 30000);

    return () => window.clearInterval(timer);
  }, []);

  const households = data?.households ?? [];
  const groups = households.flatMap(household => household.groups);
  const players = households[0]?.players ?? [];

  const playingCount = groups.filter(
    group => group.playbackState === 'PLAYBACK_STATE_PLAYING'
  ).length;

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
            <small>{playingCount} afspiller</small>
          </div>

          <button
            className="sonos-picker-toggle"
            onClick={() => setPickerOpen(open => !open)}
          >
            <Users size={15} />
            <span>Vælg rum</span>
            <small>{selectedPlayers.length} valgt</small>
            <ChevronDown
              size={15}
              className={pickerOpen ? 'sonos-chevron-open' : ''}
            />
          </button>

          {pickerOpen && (
            <div className="sonos-picker">
              <p>Vælg de rum, der skal spille sammen:</p>

              {players.map(player => {
                const checked = selectedPlayers.includes(player.id);

                return (
                  <button
                    className="sonos-player-option"
                    key={player.id}
                    onClick={() => togglePlayer(player.id)}
                    aria-pressed={checked}
                  >
                    <span className={`sonos-player-check ${checked ? 'selected' : ''}`}>
                      {checked && <Check size={12} />}
                    </span>
                    <span>{player.name}</span>
                  </button>
                );
              })}

              <button
                className="sonos-group-button"
                onClick={createGroup}
                disabled={selectedPlayers.length < 2 || grouping}
              >
                <Users size={15} />
                {grouping ? 'Samler rum…' : 'Saml valgte rum'}
              </button>

              <small>
                Vælg mindst to rum for at samle dem.
              </small>
            </div>
          )}

          {groups
            .filter(group => group.playbackState === 'PLAYBACK_STATE_PLAYING')
            .map(group => {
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
                  {!isTv && (
                    <button
                      onClick={() => sendCommand(group.id, 'previous')}
                      disabled={busy}
                      aria-label="Forrige nummer"
                    >
                      <SkipBack size={17} />
                    </button>
                  )}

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
          {groups.every(
            group => group.playbackState !== 'PLAYBACK_STATE_PLAYING'
          ) && (
            <p className="sonos-empty">
              Ingen højttalere afspiller lige nu.
            </p>
          )}
        </>
      )}
    </article>
  );
}
