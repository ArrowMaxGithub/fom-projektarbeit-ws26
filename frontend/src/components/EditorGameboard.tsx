import { useRef, useState, useEffect, type MouseEvent } from 'react'
import type { Connection, GameState, MapNode, Player, Ticket, Vehicle } from '../interfaces.ts'
import { NodeState } from './NodeState.tsx';
import { getNode, getNodeStates, getPlayerPerspective, isSameConnection } from './GameStateHelpers.tsx';
import Mapnode from './Mapnode.tsx';
import ConnContextMenu from './ConnContextMenu.tsx';
import Error from '../assets/tools/error.svg?react'
import { mapConnections, mapNodes, mapPlayers, mapVehicles, translateToSvgCoord, type ConnectionData, type NodeData, type PlayerData, type VehicleData } from './GameboardMappings.tsx';
import { PlayerFigure } from './PlayerFigure.tsx';
import { ConnectionLine } from './ConnectionLine.tsx';
import { VehicleLegend } from './VehicleLegend.tsx';

type EditorGameboardProps = {
    gamestate: GameState,
    selectedTicket: Ticket | null,
    selectedNodes: number[],
    connContextmenu: number | null,
    nodeToMove: number | null,
    errorConn: [number[], string] | null,
    resetView: boolean,
    bgImageBase64: string | null,
    nodeSize: number,
    connToAdd: Connection | null,
    connToRemove: Connection | null,
    nodeToSearch: MapNode | null,
    onClickNode: (node_id: number) => void,
    onClickMap: (mapX: number, mapY: number) => void,
    onMoveMap: (mapX: number, mapY: number) => void,
    onAcceptConnection: () => void,
    onDeleteConnection: () => void,
}

export default function EditorGameboard({ gamestate, selectedTicket, selectedNodes, connContextmenu, nodeToMove, errorConn, resetView, bgImageBase64, nodeSize, connToAdd, connToRemove, nodeToSearch, onClickNode, onClickMap, onMoveMap, onAcceptConnection, onDeleteConnection }: EditorGameboardProps) {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const [isPlaying, setIsPlaying] = useState<boolean>(false);
    const [isMouseDown, setIsMouseDown] = useState<boolean>(false);
    const [isDragging, setIsDragging] = useState<boolean>(false);
    const [center, setCenter] = useState<number[]>([600, 500]);
    const [zoom, setZoom] = useState<number>(1.0);
    const [nodeStates, setNodeStates] = useState<NodeState[]>([]);
    const [mappedConnections, setMappedConnections] = useState<ConnectionData[]>([]);
    const [mappedNodes, setMappedNodes] = useState<NodeData[]>([]);
    const [mappedPlayers, setMappedPlayers] = useState<PlayerData[]>([]);
    const [mappedVehicles, setMappedVehicles] = useState<VehicleData[]>([]);

    const view = 1000;
    const viewbox = [center[0] - view * zoom / 2, center[1] - view * zoom / 2, view * zoom, view * zoom].toString();

    useEffect(() => {
        setCenter([600, 500]);
        setZoom(1.0);
    }, [resetView])

    useEffect(() => {
        if (nodeToSearch) {
            setCenter([nodeToSearch.position_x, nodeToSearch.position_y]);
        }
    }, [nodeToSearch])

    useEffect(() => {
        const perspective = getPlayerPerspective(gamestate, 1);
        const new_node_states = getNodeStates(perspective, gamestate, selectedTicket);
        setNodeStates(new_node_states);

    }, [gamestate, selectedNodes, selectedTicket])

    useEffect(() => {
        const tempGamestate = { ...gamestate };
        let restoreIndex = -1;
        if (connToAdd) {
            tempGamestate.connections[connToAdd.connection_id] = { ...connToAdd };
        }
        if (connToRemove) {
            restoreIndex = tempGamestate.connections.findIndex(c => isSameConnection(c, connToRemove));
            if (restoreIndex !== -1) {
                delete tempGamestate.connections[restoreIndex];
            }
        }

        setMappedConnections(mapConnections(tempGamestate, selectedTicket));
        setMappedNodes(mapNodes(tempGamestate, editorPlayer.player_id, nodeStates, selectedNodes, zoom));
        setMappedPlayers(mapPlayers(tempGamestate, null, nodeSize, zoom));
        setMappedVehicles(mapVehicles(tempGamestate));

        if (connToAdd) {
            delete tempGamestate.connections[connToAdd.connection_id];
        }
        if (connToRemove) {
            if (restoreIndex !== -1) {
                tempGamestate.connections[restoreIndex] = { ...connToRemove };
            }
        }
    }, [nodeStates, connToAdd, connToRemove])

    useEffect(() => {
        setMappedConnections(mapConnections(gamestate, selectedTicket));
        setMappedNodes(mapNodes(gamestate, editorPlayer.player_id, nodeStates, selectedNodes, zoom));
        setMappedPlayers(mapPlayers(gamestate, null, nodeSize, zoom));
        setMappedVehicles(mapVehicles(gamestate));

    }, [nodeStates])

    useEffect(() => {
        const handleWheel = (e: WheelEvent) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault()
                const delta = e.deltaY * 0.001;
                setZoom((prev) => Math.min(Math.max(prev + delta, 0.25), 4.0));
            }
        }

        document.addEventListener("wheel", handleWheel, { passive: false })

        return () => {
            document.removeEventListener("wheel", handleWheel)
        }
    }, [])

    function handleMapClick(e: MouseEvent) {
        if (isDragging) {
            return;
        }

        const point = translateToSvgCoord(svgRef.current!, e.clientX, e.clientY);
        onClickMap(point.x, point.y);
    }

    function handleNodeClick(nodeId: number) {
        if (isDragging) {
            return;
        }

        onClickNode(nodeId)
    }

    function handleMouseMouse(e: MouseEvent) {
        if (nodeToMove) {
            const point = translateToSvgCoord(svgRef.current!, e.clientX, e.clientY);
            onMoveMap(point.x, point.y);
            return;
        }

        if (isMouseDown) {
            setCenter((prev) => [prev[0] - e.movementX * zoom, prev[1] - e.movementY * zoom])
            const movement = e.movementX * e.movementX + e.movementY * e.movementY;
            if (movement > 2) {
                setIsDragging(true);
            }
        }
    }

    return (
        <svg
            ref={svgRef}
            className="Gameboard"
            fill={"white"}
            stroke={"black"}
            viewBox={viewbox}
            onMouseDown={(_e) => setIsMouseDown(true)}
            onMouseUp={(e) => {
                handleMapClick(e);
                setIsMouseDown(false);
                setIsDragging(false);
            }}
            onMouseMove={handleMouseMouse}
            onMouseLeave={(_e) => setIsMouseDown(false)}>
            <rect width={gamestate.info.map_dimensions[0]} height={gamestate.info.map_dimensions[1]} fill='#141519'></rect>
            <image visibility={bgImageBase64 === null ? "hidden" : ""} x={0} y={0} width={gamestate.info.map_dimensions[0]} height={gamestate.info.map_dimensions[1]} preserveAspectRatio={"xMidYMid slice"} href={`${bgImageBase64}`}></image>
            {
                // Draw connections with nudged colored lines

                mappedConnections.map(({ id, partsIndex, color, x1, y1, x2, y2 }, _index) =>
                    <ConnectionLine key={`Connection${id}_${partsIndex}`} id={id} x1={x1} y1={y1} x2={x2} y2={y2} color={color}></ConnectionLine>
                )
            }
            {
                // Draw nodes as white numbered circles, clickable if legal dst nodes 

                mappedNodes.map(({ id, number, vehicles, is_legal, is_selected, x, y }, _index) =>
                    <Mapnode key={id} id={id} number={number} vehicles={vehicles} is_legal={isPlaying ? is_legal : true} is_selected={is_selected} x={x} y={y} size={nodeSize} onClick={handleNodeClick} scale={zoom}></Mapnode>
                )
            }
            {
                <ConnContextMenu node={getNode(gamestate, connContextmenu)!} nodeSize={nodeSize} onAccept={onAcceptConnection} onDelete={onDeleteConnection}></ConnContextMenu>
            }
            {
                <svg visibility={errorConn === null ? "hidden" : ""} x={errorConn?.at(0)?.at(0)} y={errorConn?.at(0)?.at(1)}>
                    <Error x={10} width={40} height={40}></Error>
                    <text y={27} x={50} stroke='red' fill='red'>{errorConn?.at(1)}</text>
                </svg>
            }
            {
                // Show player name and role below player's current node
                mappedPlayers.map(({ id, color, x, y, scale, isPlayer, playerName }, _index) => <PlayerFigure key={`Player${id}`} color={color} textColor={bgImageBase64 ? "#16171d" : "#9ca3af"} x={x} y={y} scale={scale} isPlayer={isPlayer} playerName={playerName}></PlayerFigure>)
            }
            {
                // Show legend of vehicles
                mappedVehicles.map(({ id, name, color, rect_x, rect_y, text_x, text_y }, _index) =>
                    <VehicleLegend key={id} name={name} color={color} rect_x={rect_x} rect_y={rect_y} text_x={text_x} text_y={text_y} textColor={bgImageBase64 ? "#16171d" : "#9ca3af"}></VehicleLegend>
                )
            }
            {
                // Show legend of last known Mister X position
                <g>
                    <circle
                        className="DefaultCursor"
                        fill="none"
                        stroke="white"
                        strokeWidth={2.5}
                        strokeLinecap="square"
                        strokeDasharray="1,2"
                        strokeDashoffset={-1}
                        pathLength={2.5 * 12}
                        cx={50}
                        cy={50 + mapVehicles(gamestate).length * 30}
                        r={12}
                    />
                    <circle
                        className="DefaultCursor"
                        fill="none"
                        stroke="crimson"
                        strokeWidth={2.5}
                        strokeLinecap="square"
                        strokeDasharray="1,2"
                        pathLength={2.5 * 12}
                        cx={50}
                        cy={50 + mapVehicles(gamestate).length * 30}
                        r={12}
                    />
                    <text
                        className="DefaultCursor VehicleLegend"
                        fill={bgImageBase64 ? "#16171d" : "#9ca3af"}
                        strokeWidth={0}
                        x={70}
                        y={57 + mapVehicles(gamestate).length * 30}
                    >- Letzte bekannte Mr. X Position</text>
                </g>
            }
        </svg>
    )
}

const taxi: Vehicle = {
    vehicle_id: 1,
    name: "Taxi"
}

const bus: Vehicle = {
    vehicle_id: 2,
    name: "Bus"
}

const subway: Vehicle = {
    vehicle_id: 3,
    name: "U-Bahn"
}

const black: Vehicle = {
    vehicle_id: 4,
    name: "Schwarze Route"
}

const allTickets: Ticket[] = [
    {
        ticket_type_id: 1,
        name: "Taxiticket",
        count: 100,
        allowed_vehicles: [taxi]
    },
    {
        ticket_type_id: 2,
        name: "Busticket",
        count: 100,
        allowed_vehicles: [bus]
    },
    {
        ticket_type_id: 3,
        name: "Undergroundticket",
        count: 100,
        allowed_vehicles: [subway]
    },
    {
        ticket_type_id: 4,
        name: "Blackticket",
        count: 100,
        allowed_vehicles: [taxi, bus, subway, black]
    }
];

const editorPlayer: Player = {
    player_id: 1,
    name: "Editor Player",
    player_type: "spieler",
    role: "mister_x",
    tickets: allTickets,
    starting_node: null,
    current_node: null,
    turn_order: 1,
};

export function defaultEditorGameState(): GameState {
    return {
        info: {
            room_id: 0,
            creator_name: "",
            map_id: 0,
            map_name: "",
            map_dimensions: [2000, 2000],
            status: "lobby",
            current_round: 1,
            current_phase: "mister_x",
            end_cause: null,
            players: 1,
            max_players: 6
        },
        active_player: 1,
        players: [editorPlayer],
        nodes: [],
        connections: [],
        vehicles: [taxi, bus, subway, black]
    }
}