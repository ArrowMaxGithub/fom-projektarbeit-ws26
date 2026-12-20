import { useEffect, useState } from 'react'
import type { Socket } from "socket.io-client";
import { getActivePlayer, getMisterX, getNode, getPlayer, getTurnOrderLabels, isGameOver } from './GameStateHelpers.tsx';
import GameInfos from './GameInfos.tsx';
import type { GameState, MapNode, Move, Ticket } from '../interfaces.ts';
import Gameboard from './Gameboard.tsx';
import TicketButton from './TicketButton.tsx';
import LobbyInfos from './LobbyInfos.tsx';
import MisterXHistory from './MisterXHistory.tsx';
import RoomEditor from './RoomEditor.tsx';
import Chat from './Chat.tsx';
import Feedback from './Feedback.tsx';
import { role_to_role_label } from './GameboardMappings.tsx';
import { NodeSearch } from './NodeSearch.tsx';
import clickUrl from "../assets/click.mp3"

type InGameProps = {
    active: boolean,
    socket: Socket,
    playerName: string,
    gameId: number | null,
    playerId: number | null,
    setAccountBarHeader: (value: string) => void,
    onSuccess: (msg: string) => void,
    onInfo: (msg: string) => void,
    onWarn: (msg: string) => void,
    onError: (msg: string) => void,
}

const audioContext = new AudioContext();

async function loadSound(url: string) {
    const response = await fetch(url);
    const data = await response.arrayBuffer();
    return await audioContext.decodeAudioData(data);
}

let click: AudioBuffer;
loadSound(clickUrl).then(buf => click = buf);

export default function InGame({ active, socket, playerName, playerId, setAccountBarHeader, onSuccess, onInfo, onWarn, onError }: InGameProps) {
    const [gamestate, setGameState] = useState<GameState | null>(null);
    const [lastMisterXShowPos, setLastMisterXShowPos] = useState<number | null>(null);
    const [revealedPositions, setRevealedPositions] = useState<Record<number, number>>({});
    const [selectedTicket, setselectedTicket] = useState<Ticket | null>(null);
    const [activeTab, setActiveTab] = useState<number>(0);
    const [nodeSize, setNodeSize] = useState<number>(40);
    const [bgImageBase64, setBgImageBase64] = useState<string | null>(null);
    const [resetView, setResetView] = useState<boolean>(false);
    const [feedbackSubmitted, setFeedbackSubmitted] = useState<number[]>([]);
    const [nodeSearchOpen, setNodeSearchOpen] = useState<boolean>(false);
    const [nodeToSearch, setNodeToSearch] = useState<MapNode | null>(null);

    const mister_x_show = [4, 9, 14, 19];

    const gameEndMessages = {
        gefangen: "Detektive haben gewonnen! Mister X wurde gefangen.",
        mr_x_blockiert: "Detektive haben gewonnen! Mister X ist blockiert.",
        mr_x_entkommen: "Mister X hat gewonnen! Er ist entkommen.",
        detektive_blockiert: "Mister X hat gewonnen! Die Detektive sind blockiert."
    };
    const endCause = gamestate?.info.end_cause;
    const gameover = gamestate !== null && isGameOver(gamestate);
    const playerRole = getPlayer(gamestate, playerId)?.role;

    useEffect(() => {
        function onGameState(new_gamestate: GameState) {
            if (new_gamestate.mister_x_revealed_positions != null) {
                const positions: Record<number, number> = {};
                let lastPosition: number | null = null;

                for (const [round, nodeId] of Object.entries(new_gamestate.mister_x_revealed_positions)) {
                    const node = getNode(new_gamestate, nodeId);

                    if (node) {
                        positions[Number(round)] = node.number;
                        lastPosition = nodeId;
                    }
                }

                setRevealedPositions(positions);
                setLastMisterXShowPos(lastPosition);
            }

            setGameState((old_gamestate) => {
                if (new_gamestate.active_player !== old_gamestate?.active_player || new_gamestate.info.current_round !== old_gamestate.info.current_round || new_gamestate.info.status !== old_gamestate.info.status) {
                    const gain = audioContext.createGain();
                    gain.gain.value = 0.2;
                    gain.connect(audioContext.destination);

                    const source = audioContext.createBufferSource();
                    source.buffer = click;
                    source.connect(gain);
                    source.start();
                }

                if (old_gamestate === null) {
                    setResetView((prev) => !prev);
                    return new_gamestate
                }

                const active_player = getActivePlayer(new_gamestate);
                const previous_active_player = getActivePlayer(old_gamestate);
                const player = getPlayer(new_gamestate, playerId);
                const mister_x = getMisterX(new_gamestate);
                const player_is_mister_x = mister_x?.player_id === playerId;
                const currentMisterXPos = getMisterX(new_gamestate)?.current_node;
                const lastMisterXPos = getMisterX(old_gamestate)?.current_node;

                if (!player || !mister_x) {
                    return new_gamestate;
                }

                if (
                    new_gamestate.mister_x_revealed_positions == null &&
                    currentMisterXPos &&
                    mister_x_show.includes(new_gamestate.info.current_round ?? 0) &&
                    active_player === mister_x &&
                    previous_active_player?.role !== "mister_x"
                ) {
                    setLastMisterXShowPos(currentMisterXPos);

                    const node = getNode(new_gamestate, currentMisterXPos);

                    if (node) {
                        setRevealedPositions(old => ({ ...old, [new_gamestate.info.current_round ?? 0]: node.number }));
                    }
                }

                // Remember last known Mister-X position as Mister-X during detective rounds.
                if (lastMisterXPos && currentMisterXPos === null && player_is_mister_x) {
                    mister_x.current_node = lastMisterXPos;
                }

                return new_gamestate;
            });
        }

        function onLoadBackground(bgImageBase64: string | null) {
            setBgImageBase64(bgImageBase64 ?? null);
        }

        socket.on('gamestate', onGameState);
        socket.on('load_background', onLoadBackground);

        return () => {
            socket.off('gamestate', onGameState);
            socket.off('load_background', onLoadBackground);
        };
    }, [socket, playerId]);

    useEffect(() => {
        if (!playerId || !gamestate) {
            return;
        }

        setAccountBarHeader(`${gamestate?.info.status === "lobby" ? "Raumeditor: " : ""}Raum ${gamestate?.info.room_id} - ${gamestate?.info.map_name}`);
        if (isGameOver(gamestate)) {
            setActiveTab(0);
        }
    }, [playerId, gamestate])

    useEffect(() => {
        function handleKeyPress(e: KeyboardEvent) {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                setNodeSearchOpen(true);
            } else if (e.key === "Escape") {
                e.preventDefault();
                setNodeSearchOpen(false);
            }
        }

        document.addEventListener("keydown", handleKeyPress);
        return () => {
            document.removeEventListener("keydown", handleKeyPress);
        }
    }, [active])

    function makeMove(to_node: number) {
        if (gameover) {
            return;
        }

        if (!gamestate || !playerId) {
            onWarn("Kein aktiver Spielteilnehmer");
            return;
        }

        const player = getPlayer(gamestate, playerId);
        const active_player = getActivePlayer(gamestate);

        if (!player) {
            onError(`Unbekannter Spieler mit ID: ${playerId}`);
            return;
        }

        if (!player.current_node) {
            onError(`Spieler hat keinen aktuellen Knoten: ${playerId}`);
            return;
        }

        if (!active_player) {
            onError(`Keinen aktiven Spieler gefunden`);
            return;
        }

        if (!active_player.current_node) {
            onError(`Aktiver Spieler hat keinen aktuellen Knoten`);
            return;
        }

        let from_node;
        let ticket;
        if (active_player.player_type === "bobby") {
            from_node = active_player.current_node;
            ticket = null;
        } else {
            from_node = player.current_node;
            ticket = selectedTicket;
        }

        const move: Move = {
            player_id: playerId,
            game_id: gamestate.info.room_id,
            from_node,
            to_node: to_node,
            ticket,
        }
        socket.emit("move", move)

        setselectedTicket(null);
    }

    function chooseRole(role: "mister_x" | "detektiv" | null) {
        if (playerId === null) return;

        socket.emit("choose_role", {
            game_id: gamestate?.info.room_id,
            player_id: playerId,
            role: role
        }, (success: boolean) => {
            if (success) {
                onInfo(`Rolle ${role_to_role_label(role)} ausgewählt`);
            } else {
                onWarn(`Rolle ${role_to_role_label(role)} konnte nicht ausgewählt werden`);
            }
        });
    }

    function handleSelectTicket(ticket: Ticket) {
        if (!gamestate) {
            return
        }

        if (ticket === selectedTicket) {
            setselectedTicket(null)
        } else {
            setselectedTicket(ticket)
        }
    }

    function handleStartGame() {
        socket.emit("start_game", {
            game_id: gamestate?.info.room_id,
            player_id: playerId
        });
    }

    function findNode(searchText: string) {
        if (!gamestate || searchText.length == 0) {
            return;
        }

        const num = parseInt(searchText);
        const node = gamestate?.nodes.find(n => n.number === num) ?? null;
        const playerNodeId = gamestate?.players.find(p => p.name.toLowerCase().startsWith(searchText.toLowerCase()))?.current_node ?? null;
        const playerNode = getNode(gamestate, playerNodeId);

        if (node) {
            setNodeToSearch(node);
        } else if (playerNode) {
            setNodeToSearch(playerNode)
        } else {
            setNodeToSearch(null);
        }
    }

    if (!active || !playerId) {
        return null
    }

    const player = getPlayer(gamestate, playerId);

    return <div className="InGame">
        <div className="MainPanel">
            <Gameboard playerId={playerId} gamestate={gamestate} lastMisterXShowPos={lastMisterXShowPos} selectedTicket={gameover ? null : selectedTicket} makeMove={makeMove} nodeSize={nodeSize} bgImageBase64={bgImageBase64} resetView={resetView} nodeToSearch={nodeToSearch}></Gameboard>
            <NodeSearch nodeSearchOpen={nodeSearchOpen} setNodeSearchOpen={setNodeSearchOpen} onChange={findNode}></NodeSearch>
            <div className="GameControlButtons" hidden={!(gamestate?.info.status === "laufend" && gamestate?.info.current_round === 0)}>
                <button
                    disabled={playerId === null}
                    onClick={handleStartGame}
                >Spiel starten</button>
                <button onClick={() => chooseRole("mister_x")}>Mister X wählen</button>
                <button onClick={() => chooseRole("detektiv")}>Detektiv wählen</button>
                <button onClick={() => chooseRole(null)}>Zuschauer wählen</button>
            </div>
        </div>

        <div className="SidePanel">
            <div className="SidePanelTop">
                {gamestate?.info.status === "lobby" ? <RoomEditor socket={socket} gamestate={gamestate} playerId={playerId} playerName={playerName}></RoomEditor> : <>
                    <div className='SidepanelTabs'>
                        <button aria-pressed={activeTab === 0} onClick={() => setActiveTab(0)}>Spielinformationen</button>
                        <button aria-pressed={activeTab === 1} onClick={() => setActiveTab(1)}>Lobbyinformationen</button>
                        <button aria-pressed={activeTab === 2} onClick={() => setActiveTab(2)}>Zughistorie Mister X</button>
                    </div>

                    {activeTab == 0 && <>
                        {gameover && (
                            <div className="GameResult" role="status">
                                <h2>Spiel beendet</h2>
                                <p>{endCause ? gameEndMessages[endCause] : "Das Spiel wurde abgebrochen."}</p>

                                {gamestate?.info.status === "beendet" &&
                                    (playerRole === "mister_x" || playerRole === "detektiv") &&
                                    (feedbackSubmitted.includes(playerId)
                                        ? <button disabled>Feedback gesendet</button>
                                        : <Feedback
                                            key={playerId}
                                            socket={socket}
                                            playerId={playerId}
                                            gameId={gamestate.info.room_id}
                                            onError={onError}
                                            onSubmitted={() => {
                                                setFeedbackSubmitted(old => [...old, playerId]);
                                                onSuccess("Vielen Dank für dein Feedback!");
                                            }}
                                        />
                                    )
                                }

                            </div>
                        )}
                        <GameInfos
                            gameover={gameover}
                            turn_order={getTurnOrderLabels(gamestate) ?? []}
                            round={gamestate?.info.current_round ?? 0}
                            active_player={getActivePlayer(gamestate)?.name ?? "-"}
                            mister_x_show={mister_x_show}
                            findPlayer={findNode}>
                        </GameInfos>

                        <div className="Ticketbuttons" inert={gameover}>
                            {
                                player?.tickets.filter(t => player.role == "detektiv" ? t.ticket_type_id <= 3 : t).map((ticket, _index) =>
                                    <TicketButton key={ticket.ticket_type_id}
                                        ticket={ticket} selectedTicket={gameover ? null : selectedTicket}
                                        bobbby_round={getActivePlayer(gamestate)?.player_type === "bobby" && player?.role == 'detektiv'}
                                        onClick={handleSelectTicket}>
                                    </TicketButton>)
                            }
                        </div>
                    </>}

                    {activeTab == 1 &&
                        <LobbyInfos players={gamestate?.players ?? []} findPlayer={findNode}></LobbyInfos>
                    }

                    {activeTab == 2 &&
                        <MisterXHistory
                            moves={gamestate?.mister_x_moves ?? []}
                            mister_x_show={mister_x_show}
                            revealedPositions={revealedPositions}>
                        </MisterXHistory>
                    }
                </>}
            </div>
            <Chat active={active} socket={socket} playerName={playerName} />
        </div>
    </div >
}