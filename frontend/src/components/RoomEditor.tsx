import { useEffect, useState } from 'react'
import type { Socket } from "socket.io-client";
import type { GameState, RoomSettings, StartGame } from '../interfaces.ts';

type MapOption = {
    map_id: number,
    name: string,
    version: number,
}

type RoomEditorProps = {
    socket: Socket,
    gamestate: GameState,
    playerId: number,
    playerName: string,
}

export default function RoomEditor({ socket, gamestate, playerId, playerName }: RoomEditorProps) {
    const [maps, setMaps] = useState<MapOption[]>([]);
    const isHost = gamestate.info.creator_name === playerName;

    useEffect(() => {
        socket.emit("list_maps", (available_maps: MapOption[] | undefined) => {
            if (available_maps !== undefined) {
                setMaps(available_maps);
            } else {
                console.error("Failed to load maps");
            }
        });
    }, [socket]);

    function handleSettingsChange(map_id: number, max_players: number) {
        const settings: RoomSettings = {
            player_id: playerId,
            game_id: gamestate.info.room_id,
            map_id: map_id,
            max_players: max_players,
        }
        socket.emit("room_settings", settings);
    }

    function handleSwitchToGame() {
        const start: StartGame = {
            player_id: playerId,
            game_id: gamestate.info.room_id,
        }
        socket.emit("switch_to_game", start);
    }

    return <div className="RoomEditor">
        <label>
            Maximale Spieleranzahl:
            <select
                value={gamestate.info.max_players ?? 2}
                disabled={!isHost}
                onChange={(event) => handleSettingsChange(gamestate.info.map_id, Number(event.target.value))}
            >
                {[2, 3, 4, 5, 6].map(count =>
                    <option key={count} value={count}>{count}</option>
                )}
            </select>
        </label>
        <label>
            Karte:
            <select
                value={gamestate.info.map_id ?? ""}
                disabled={!isHost}
                onChange={(event) => handleSettingsChange(Number(event.target.value), gamestate.info.max_players ?? 2)}
            >
                {maps.map(map =>
                    <option key={map.map_id} value={map.map_id}>{map.name} (Version {map.version})</option>
                )}
            </select>
        </label>
        <label>
            Regeln:
            <select disabled={!isHost}>
                <option>Standard</option>
            </select>
        </label>
        <button disabled={!isHost} onClick={handleSwitchToGame}>Festlegen</button>
    </div>
}