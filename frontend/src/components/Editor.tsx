import { useEffect, useState, type MouseEvent } from "react";
import type { Connection, ExportedMap, GameState, MapNode, Ticket } from "../interfaces";
import EditorGameboard, { defaultEditorGameState } from "./EditorGameboard";
import { getNextConnectionId, getNextNodeId, getNextNodeNumber, getNode, getVehicleByName, isCrossingConnection, isEndingConnection, isOverlappingConnection, isSameConnection, repopulateIds, splitExistingConnections } from "./GameStateHelpers";
import { EditorTools } from "./EditorTools";
import EditorFilters from "./EditorFilters";
import Chat from "./Chat";
import { NodeSearch } from "./NodeSearch";

type MapOption = {
    map_id: number,
    name: string,
    version: number,
}

type EditorProps = {
    active: boolean,
    socket: any,
    playerName: string,
    onSuccess: (msg: string) => void,
    onInfo: (msg: string) => void,
    onWarn: (msg: string) => void,
    onError: (msg: string) => void,
}

export default function Editor({ active, socket, playerName, onSuccess, onInfo, onWarn, onError }: EditorProps) {
    const [importMap, setImportMap] = useState<MapOption | null>(null);
    const [maps, setMaps] = useState<MapOption[]>([]);
    const [gamestateHistory, setGameStateHistory] = useState<GameState[]>([]);
    const [historyIndex, setHistoryIndex] = useState<number>(-1);
    const [gamestate, setGameState] = useState<GameState>(defaultEditorGameState());
    const [selectedTicket, setselectedTicket] = useState<Ticket | null>(null);
    const [activeTool, setActiveTool] = useState<string | null>(null);
    const [activeConnPalette, setActiveConnPalette] = useState<string>("Taxi");
    const [selectedNodes, setSelectedNodes] = useState<number[]>([]);
    const [connContextMenu, setConnContextMenu] = useState<number | null>(null);
    const [activeConn, setActiveConn] = useState<Connection | null>(null);
    const [nodeToMove, setNodeToMove] = useState<number | null>(null);
    const [errorConn, setoErrorConn] = useState<[number[], string] | null>(null);
    const [mapName, setmapName] = useState<string>("");
    const [resetView, setResetView] = useState<boolean>(false);
    const [bgImageBase64, setBgImageBase64] = useState<string | null>(null);
    const [nodeSize, setNodeSize] = useState<number>(40);
    const [connToAdd, setConnToAdd] = useState<Connection | null>(null);
    const [connToRemove, setConnToRemove] = useState<Connection | null>(null);
    const [nodeSearchOpen, setNodeSearchOpen] = useState<boolean>(false);
    const [nodeToSearch, setNodeToSearch] = useState<MapNode | null>(null);

    const SAVE_INTERVAL = 30_000;

    function save() {
        if (active) {
            setHistoryIndex((prevIndex) => {
                setGameStateHistory((prev) => {
                    return [...prev.slice(0, prevIndex + 1), { ...gamestate, connections: gamestate.connections.filter(c => c), nodes: gamestate.nodes.filter(n => n) }];
                });
                return prevIndex + 1;
            })
            onInfo("Karte gespeichert");
        }
    }

    useEffect(() => {
        const interval = setInterval(() => save(), SAVE_INTERVAL);
        return () => clearInterval(interval);
    }, [active, gamestate, historyIndex]);

    useEffect(() => {
        function handleKeyPress(e: KeyboardEvent) {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                save();
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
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
    }, [active, gamestate])

    useEffect(() => {
        socket.emit("list_maps", (available_maps: MapOption[] | undefined) => {
            if (available_maps !== undefined) {
                setMaps(available_maps);
            } else {
                console.error("Failed to load maps");
            }
        });
    }, [socket]);

    useEffect(() => {
        function onImport(map: ExportedMap) {
            onSuccess(`Karte ${map.name} erfolgreich importiert`);
            handleResetEditor();
            setmapName(map.name);
            setGameState(prev => {
                const new_gamestate = {
                    ...prev,
                    info: {
                        ...prev.info,
                        map_dimensions: map.dimensions,
                    },
                    connections: map.connections,
                    nodes: map.nodes,
                }

                return new_gamestate;
            });

            setBgImageBase64(map.background);
        }

        socket.on('import_map', onImport);

        return () => {
            socket.off('import_map', onImport);
        };
    }, [socket])

    useEffect(() => {
        setActiveConn((prev) => {
            const nodes = selectedNodes;
            const conn = prev ?? startNewConnection(nodes);
            conn.from_node_id = nodes.at(0) ?? -1;
            conn.via = nodes.slice(1, -1) ?? [];
            conn.to_node_id = nodes.at(-1) ?? -1;
            return { ...conn };
        });
    }, [selectedNodes])

    useEffect(() => {
        setActiveConn(prev => {
            if (!prev) return null;
            const nodes = [prev.from_node_id, ...prev.via, prev.to_node_id];

            // Check existing connections for any overlap or crossings, including vias => if already used for this vehicle: remove overlap from selected nodes with error
            if (activeTool === "add_conn") {
                for (let i = 0; i <= nodes.length - 1; i++) {
                    const vehicle = prev?.vehicle_id;
                    const overlap = isOverlappingConnection(gamestate, prev);
                    const crossing = isCrossingConnection(gamestate, prev);
                    const ending = isEndingConnection(gamestate, prev);

                    if (overlap.length !== 0) {
                        onError("Verbindung konnte nicht hinzugefügt werden");
                        const overlap_0 = getNode(gamestate, overlap[0])!;
                        const overlap_1 = getNode(gamestate, overlap[1])!;
                        const x = overlap_0.position_x + (overlap_1.position_x - overlap_0.position_x) / 2;
                        const y = overlap_0.position_y + (overlap_1.position_y - overlap_0.position_y) / 2;
                        setoErrorConn([[x, y], "Duplikat"]);
                        setSelectedNodes(prev_nodes => {
                            const new_nodes = prev_nodes.filter(n => n !== overlap[1]);
                            prev.to_node_id = new_nodes.at(-1) ?? new_nodes[0] ?? -1;
                            return new_nodes;
                        });
                        return null;
                    }

                    if (crossing.length !== 0) {
                        onError("Verbindung konnte nicht hinzugefügt werden");
                        const cross = getNode(gamestate, crossing[2])!;
                        const x = cross.position_x;
                        const y = cross.position_y;
                        setoErrorConn([[x, y], "Kreuzung benötigt Umsteigepunkt"]);
                        setSelectedNodes(prev_nodes => {
                            const new_nodes = prev_nodes.filter(n => n !== crossing[1]);
                            prev.via = prev.via.filter(v => v !== crossing[2]);
                            prev.to_node_id = new_nodes.at(-1) ?? new_nodes[0] ?? -1;
                            return new_nodes;
                        });
                        return null;
                    }

                    if (ending.length !== 0) {
                        onError("Verbindung konnte nicht hinzugefügt werden");
                        const end = getNode(gamestate, ending[2])!;
                        const x = end.position_x;
                        const y = end.position_y;
                        setoErrorConn([[x, y], "Haltepunkt benötigt"]);
                        setSelectedNodes(prev_nodes => {
                            const new_nodes = prev_nodes.filter(n => n !== ending[1]);
                            prev.via = prev.via.filter(v => v !== ending[2]);
                            prev.to_node_id = new_nodes.at(-1) ?? new_nodes[0] ?? -1;
                            return new_nodes;
                        });
                        return null;
                    }
                }
            }

            if (nodes.length >= 2) {
                setConnContextMenu(nodes.at(-1)!);
            } else {
                setConnContextMenu(null);
            }

            return prev;
        });
    }, [activeConn, gamestate])

    useEffect(() => {
        if (activeTool === "add_conn") {
            setConnToAdd(activeConn);
        } else if (activeTool === "remove_conn") {
            setConnToRemove(activeConn);
        }
    }, [activeConn])

    if (!active) {
        return null
    }

    function restoreLastHistory() {
        setHistoryIndex((prevIndex) => {
            const index = prevIndex - 1;
            setGameStateHistory((prev) => {
                const restore = prev[index];
                if (restore) {
                    setGameState({ ...gamestate, connections: restore.connections.filter(c => c), nodes: restore.nodes.filter(n => n) });
                    setActiveConn(null);
                    setConnToAdd(null);
                    setConnToRemove(null);
                    setSelectedNodes([]);
                } else {
                    onWarn("Kein Savestate vorhanden");
                }
                return prev;
            })
            return index;
        })
    }

    function restoreNextHistory() {
        setHistoryIndex((prevIndex) => {
            const index = prevIndex + 1;
            setGameStateHistory((prev) => {
                const restore = prev.at(index);
                if (restore) {
                    setGameState({ ...gamestate, connections: restore.connections.filter(c => c), nodes: restore.nodes.filter(n => n) });
                    setActiveConn(null);
                    setConnToAdd(null);
                    setConnToRemove(null);
                    setSelectedNodes([]);
                } else {
                    onWarn("Kein Savestate vorhanden");
                }
                return prev;
            })
            return index;
        })
    }

    function startNewConnection(nodes: number[]): Connection {
        const vehicle_id = getVehicleByName(gamestate, activeConnPalette)!.vehicle_id;
        const connection_id = getNextConnectionId(gamestate);
        const from_node_id = nodes.at(0)!;
        const to_node_id = nodes.at(-1)!;
        const via = nodes.slice(1, -1) ?? [];

        const conn: Connection = {
            connection_id,
            from_node_id,
            to_node_id,
            vehicle_id,
            via
        };

        return conn;
    }

    function makeMove(to_node_id: number) {

    }

    function handleAddNode(x: number, y: number) {
        if (x < 0 || y < 0 || x > gamestate.info.map_dimensions[0] || y > gamestate.info.map_dimensions[1]) {
            return;
        }

        setGameState((prev) => {
            const node_id = getNextNodeId(gamestate);
            const number = getNextNodeNumber(gamestate);
            const node: MapNode = {
                node_id,
                number,
                position_x: x,
                position_y: y
            }
            return {
                ...prev,
                nodes: [...prev.nodes, node],
            }
        });
    }

    function handleMoveNode(x: number, y: number) {
        setNodeToMove(prev => {
            if (!prev) return null;

            const node = getNode(gamestate, prev);
            if (!node) return null;
            node.position_x = x;
            node.position_y = y;

            return prev;
        })

        setGameState((prev) => {
            return {
                ...prev,
            };
        });
    }

    function handleRemoveNode(nodeId: number) {
        setGameState((prev) => {
            const connections = prev.connections.map(c => {
                const nodes = [c.from_node_id, ...c.via, c.to_node_id];
                if (!nodes.includes(nodeId)) {
                    return c;
                }

                if (c.via.includes(nodeId)) {
                    return {
                        ...c,
                        via: c.via.filter(n => n !== nodeId)
                    };
                }

                if (c.to_node_id === nodeId && c.via.length > 0) {
                    return {
                        ...c,
                        via: c.via.slice(0, -1),
                        to_node_id: c.via.at(-1)!
                    };
                }

                if (c.from_node_id === nodeId && c.via.length > 0) {
                    return {
                        ...c,
                        from_node_id: c.via.at(0)!,
                        via: c.via.slice(1)
                    };
                }

                return undefined;
            }).filter(c => c !== undefined);

            const newGamestate = {
                ...prev,
                connections,
                nodes: prev.nodes.filter(node => node.node_id !== nodeId)
            };
            return repopulateIds(newGamestate);
        });
    }

    function handleAcceptConnection() {
        if (!activeConn) return;
        if (activeConn.from_node_id === activeConn.to_node_id) return;

        setConnToAdd(null);
        setConnToRemove(null);
        setActiveConn(null);
        setConnContextMenu(null);
        setSelectedNodes([]);
        setoErrorConn(null);
        setGameState(prev => {
            if (activeTool === "add_conn") {
                prev.connections[activeConn.connection_id] = activeConn;
                splitExistingConnections(gamestate, activeConn);
            } else {
                prev.connections = prev.connections.filter(c => !isSameConnection(c, activeConn));
            }
            return {
                ...prev,
            }
        });
    }

    function handleRejectConnection() {
        setConnToAdd(null);
        setConnToRemove(null);
        setActiveConn(null);
        setConnContextMenu(null);
        setSelectedNodes([]);
        setoErrorConn(null);
        setGameState(prev => {
            return {
                ...prev
            }
        });
    }

    function handlePlacePlayer(node_id: number) {

    }

    function handleMapMove(x: number, y: number) {
        if (nodeToMove) {
            handleMoveNode(x, y);
        }
    }

    function handleMapClick(x: number, y: number) {
        if (activeTool === "add_conn" || activeTool === "remove_conn" || activeTool === "remove_node") return;
        if (activeTool === "move_node") return handleMoveNode(x, y);

        const closeNode = gamestate.nodes.find(n => Math.sqrt(Math.pow(n.position_x - x, 2) + Math.pow(n.position_y - y, 2)) < nodeSize);

        if (closeNode) {
            setNodeToMove(prev => {
                if (prev === closeNode.node_id) return null;
                closeNode.position_x = x;
                closeNode.position_y = y;
                return closeNode.node_id;
            });
            setGameState((prev_gamestate) => {
                return {
                    ...prev_gamestate,
                };
            });
            return;
        }

        if (activeTool === "add_node") return handleAddNode(x, y);
    }

    function handleNodeClick(node: number) {
        if (activeTool === "add_node") {
            return;
        }

        if (activeTool === "move_node") {
            return setNodeToMove(prev => prev === node ? null : node);
        }

        if (activeTool === "remove_node") {
            return handleRemoveNode(node);
        }

        if (activeTool === "add_conn" || activeTool === "remove_conn") {
            setSelectedNodes(prev => {
                let nodes;
                if (prev.includes(node)) {
                    nodes = prev.filter(n => n !== node);
                } else {
                    nodes = [...prev, node];
                }
                return nodes;
            });

            setoErrorConn(null);
        }
    }

    function handleSelectTool(e: MouseEvent, tool: string) {
        e.stopPropagation();

        setSelectedNodes([]);
        setNodeToMove(null);
        setActiveConnPalette("Taxi");
        setoErrorConn(null);
        setConnToAdd(null);
        setConnToRemove(null);
        setActiveConn(null);

        if (activeTool === tool) {
            setActiveTool(null);
        } else {
            setActiveTool(tool);
        }
    }

    function handleSelectTicket(ticket: Ticket) {
        if (ticket.ticket_type_id === selectedTicket?.ticket_type_id) {
            setselectedTicket(null);
        } else {
            setselectedTicket(ticket);
        }
    }

    function handleSelectConnPalette(e: MouseEvent, name: string) {
        e.stopPropagation();
        setoErrorConn(null);
        setConnToAdd(null);
        setConnToRemove(null);
        setActiveConn(null);
        setSelectedNodes([]);
        setActiveConnPalette(name);
        if (activeConn) {
            activeConn.vehicle_id = getVehicleByName(gamestate, name)?.vehicle_id!;
        }
    }

    function handleResetEditor() {
        setGameStateHistory([]);
        setGameState(defaultEditorGameState);
        setSelectedNodes([]);
        setselectedTicket(null);
        setNodeToMove(null);
        setActiveTool(null);
        setActiveConnPalette("Taxi");
        setoErrorConn(null);
        setActiveConn(null);
        setResetView((prev) => !prev);
        setBgImageBase64(null);
        setConnToAdd(null);
        setConnToRemove(null);
        setNodeSearchOpen(false);
        setNodeToSearch(null);
        setImportMap(null);
        setmapName("");
    }

    function handleExportMap() {
        const exported_map: ExportedMap = {
            name: mapName,
            dimensions: [gamestate.info.map_dimensions[0], gamestate.info.map_dimensions[1]],
            nodes: gamestate.nodes.filter(n => n),
            connections: gamestate.connections.filter(c => c),
            vehicles: gamestate.vehicles.filter(v => v),
            background: bgImageBase64,
        };
        socket.emit("export_map", exported_map, (result: any) => {
            if (result !== undefined) {
                onSuccess(`Karte ${exported_map.name} wurde erfolgreich exportiert`);
            }
        });
    }

    function handleImportMap() {
        if (!importMap) {
            onWarn("Keine Karte für Import ausgewält")
            return
        }
        socket.emit("import_map", importMap?.map_id);
    }

    function handleWidthChange(width: number) {
        setGameState((prev) => {
            return {
                ...prev,
                info: {
                    ...prev.info,
                    map_dimensions: [width, prev.info.map_dimensions[1]]
                }
            }
        })
    }

    function handleHeightChange(height: number) {
        setGameState((prev) => {
            return {
                ...prev,
                info: {
                    ...prev.info,
                    map_dimensions: [prev.info.map_dimensions[0], height]
                }
            }
        })
    }

    function handleBackgroundChange(files: FileList | null) {
        if (!files) {
            return;
        }

        const file = files[0];

        if (!file.name.endsWith(".png")) {
            onWarn("Nur .PNG Dateien sind als Hintergrund erlaubt");
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const base64: string = e.target?.result as string;
            setBgImageBase64(base64);
        };
        reader.readAsDataURL(file);
    }

    function findNode(searchText: string) {
        if (searchText.length == 0) {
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

    return <div className="Editor">
        <div className="MainPanel">
            <EditorGameboard gamestate={gamestate} selectedTicket={selectedTicket} selectedNodes={selectedNodes} onClickNode={handleNodeClick} onClickMap={handleMapClick} onMoveMap={handleMapMove} onAcceptConnection={handleAcceptConnection} onDeleteConnection={handleRejectConnection} connContextmenu={connContextMenu} nodeToMove={nodeToMove} errorConn={errorConn} resetView={resetView} bgImageBase64={bgImageBase64} nodeSize={nodeSize} connToAdd={connToAdd} connToRemove={connToRemove} nodeToSearch={nodeToSearch}></EditorGameboard>
            <NodeSearch nodeSearchOpen={nodeSearchOpen} setNodeSearchOpen={setNodeSearchOpen} onChange={findNode}></NodeSearch>
        </div>
        <div className="SidePanel">
            <div className="SidePanelTop">
                <div className="EditorSettings">
                    <form>
                        <label htmlFor="MapNameInput"><abbr title="Maximal 20 Alphanumerische Zeichen">Kartenname</abbr>: </label>
                        <input
                            id="MapNameInput"
                            value={mapName}
                            onChange={(e) =>
                                setmapName(e.target.value)
                            }
                            placeholder=""
                        />
                    </form>
                    <form>
                        <label htmlFor="MapWidth"><abbr title="Abhängig von Hintergrundgröße zwischen 1000 und 4000">Kartenbreite</abbr>: </label>
                        <input id="MapWidth" type="number" onChange={(e) => handleWidthChange(e.target.valueAsNumber)} value={gamestate.info.map_dimensions[0]} />
                    </form>
                    <form>
                        <label htmlFor="MapHeight"><abbr title="Abhängig von Hintergrundgröße zwischen 1000 und 4000">Kartenhöhe</abbr>: </label>
                        <input id="MapHeight" type="number" onChange={(e) => handleHeightChange(e.target.valueAsNumber)} value={gamestate.info.map_dimensions[1]} />
                    </form>
                    <form>
                        <label htmlFor="MapBackground"><abbr title="Am besten geeignet sind Bilder in Graustufen">Hintergrundbild</abbr>: </label>
                        <input id="MapBackground" type="file" onChange={(e) => handleBackgroundChange(e.target.files)} />
                    </form>
                    <div className="ImportMap" title="Zu importierende Karte aus Dropdown auswählen">
                        <button title="Ausgewählte Karte importieren" onClick={() => {
                            if (!importMap) {
                                onWarn("Keine Karte für Import ausgewählt");
                                return;
                            }
                            if (confirm(`Soll die Karte ${importMap.name} Version ${importMap.version} importiert werden?`)) {
                                handleImportMap()
                            }
                        }}>Karte importieren</button>
                        <form>
                            <label htmlFor="ImportMapSelect"><abbr title="Zu importierende Karte aus Dropdown auswählen">Karte</abbr>: </label>
                            <select
                                id="ImportMapSelect"
                                value={`${importMap?.map_id}-${importMap?.version}-${importMap?.name}`}
                                onChange={(ev) => {
                                    const [map_id, version, name] = ev.target.value.split("-", 3);
                                    const option: MapOption = {
                                        map_id: parseInt(map_id),
                                        name,
                                        version: parseInt(version)
                                    };
                                    setImportMap(option);
                                }}
                            >
                                <option value="">-</option>
                                {maps.map(map =>
                                    <option key={map.map_id} value={`${map.map_id}-${map.version}-${map.name}`}>{map.name} (Version {map.version})</option>
                                )}
                            </select>
                        </form>
                    </div>
                    <button title="Karte verwerfen und Map Editor zurücksetzen" onClick={() => confirm(`Soll die Karte ${mapName} zurückgesetzt werden?`) ? handleResetEditor() : null}>Karte zurücksetzen</button>
                    <button title="Karte fertigstellen und als neue Version hochladen" onClick={() => confirm(`Soll die Karte ${mapName} final exportiert werden?`) ? handleExportMap() : null}>Karte exportieren</button>
                    <div className="EditorSaveButtons">
                        <button title="Letzten Stand wiederherstellen" disabled={historyIndex < 1} onClick={restoreLastHistory}>←</button>
                        <button title="Stand abspeichern" onClick={save}>💾</button>
                        <button title="nächsten Stand wiederherstellen" disabled={historyIndex >= gamestateHistory.length - 1} onClick={restoreNextHistory}>→</button>

                    </div>
                </div>
                <div className="EditorInteractions">
                    <EditorTools activeTool={activeTool} activeConnPalette={activeConnPalette} handleSelectTool={handleSelectTool} handleSelectConnPalette={handleSelectConnPalette}></EditorTools>
                    <EditorFilters tickets={gamestate.players[0].tickets} selectedTicket={selectedTicket} handleSelectTicket={handleSelectTicket}></EditorFilters>
                </div>
            </div>
            <Chat active={active} socket={socket} playerName={playerName} />
        </div>
    </div>
}
