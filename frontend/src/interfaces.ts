// Generated from a Pydantic-SocketIO AsyncAPI contract. Do not edit.
// Client: Socket<ServerToClientEvents, ClientToServerEvents>.
// Server: Server<ClientToServerEvents, ServerToClientEvents> for /; Namespace<...> for other paths.
export type Role = "mister_x" | "detektiv";
export type EndCause = "gefangen" | "mr_x_blockiert" | "mr_x_entkommen" | "detektive_blockiert";
export type Nodes = MapNode[];
export type Connections = Connection[];
export type Vehicles = Vehicle[];
export type FreeTextAnswers = {
  [k: string]: string;
} | null;
export type Status = "lobby" | "laufend" | "beendet" | "abgebrochen";
export type Phase = "mister_x" | "detektive";
export type PlayerType = "spieler" | "bobby" | "zuschauer";
export type AllowedVehicles = Vehicle[];
export type Tickets = Ticket[];
export type Players = Player[];
export type Nodes1 = MapNode[];
export type Connections1 = Connection[];
export type Vehicles1 = Vehicle[];
export type MisterXRevealedPositions = {
  [k: string]: number;
} | null;
export type RootLobbyPayloadArgument1 = GameInfo[];

export interface ChatMessage {
  sender: string;
  content: string;
}
export interface ChooseRole {
  player_id: number;
  game_id: number;
  role: Role | null;
}
export interface Connection {
  connection_id: number;
  from_node_id: number;
  to_node_id: number;
  vehicle_id: number;
  via: number[];
}
export interface ExportedMap {
  name: string;
  dimensions: number[];
  nodes: Nodes;
  connections: Connections;
  vehicles: Vehicles;
  background: string | null;
}
export interface MapNode {
  node_id: number;
  number: number;
  position_x: number;
  position_y: number;
}
/**
 * Vehicle(*, vehicle_id: int, name: str)
 */
export interface Vehicle {
  vehicle_id: number;
  name: string;
}
export interface Feedback {
  player_id: number;
  game_id: number;
  standard_answers: StandardAnswers;
  free_text_answers?: FreeTextAnswers;
}
export interface StandardAnswers {
  [k: string]: number;
}
export interface GameInfo {
  room_id: number;
  creator_name: string;
  map_id: number;
  map_name: string;
  map_dimensions: number[];
  status: Status;
  current_round: number | null;
  current_phase: Phase | null;
  end_cause: EndCause | null;
  players: number | null;
  max_players: number;
}
export interface GameState {
  info: GameInfo;
  active_player: number | null;
  players: Players;
  nodes: Nodes1;
  connections: Connections1;
  vehicles: Vehicles1;
  mister_x_moves?: string[];
  mister_x_revealed_positions?: MisterXRevealedPositions;
}
export interface Player {
  player_id: number;
  name: string;
  player_type: PlayerType;
  role: Role | null;
  tickets: Tickets;
  starting_node: number | null;
  current_node: number | null;
  turn_order: number | null;
}
export interface Ticket {
  ticket_type_id: number;
  name: string;
  count: number;
  allowed_vehicles: AllowedVehicles;
}
export interface Move {
  player_id: number;
  game_id: number;
  from_node: number;
  to_node: number;
  ticket: Ticket | null;
}
export interface RoomSettings {
  player_id: number;
  game_id: number;
  map_id: number;
  max_players: number;
}
export interface StartGame {
  player_id: number;
  game_id: number;
}
export namespace Root {
  export const path = "/";
  export interface ClientToServerEvents {
    "chat": (...args: [...[message: ChatMessage], ack?: (...args: unknown[]) => void]) => void;
    "choose_role": (...args: [...[choice: ChooseRole], ack?: (...args: unknown[]) => void]) => void;
    "export_map": (...args: [...[exported_map: ExportedMap], ack?: (...args: unknown[]) => void]) => void;
    "feedback": (...args: [...[feedback: Feedback], ack?: (...args: unknown[]) => void]) => void;
    "import_map": (...args: [...[map_id: number], ack?: (...args: unknown[]) => void]) => void;
    "list_maps": (...args: [...[], ack?: (...args: unknown[]) => void]) => void;
    "login": (...args: [...[player_name: string], ack?: (...args: unknown[]) => void]) => void;
    "logout": (...args: [...[player_id: number], ack?: (...args: unknown[]) => void]) => void;
    "move": (...args: [...[move: Move], ack?: (...args: unknown[]) => void]) => void;
    "reset_database": (...args: [...[], ack?: (...args: unknown[]) => void]) => void;
    "room_create": (...args: [...[player_id: number], ack?: (...args: unknown[]) => void]) => void;
    "room_delete": (...args: [...[player_id: number, room_id: number], ack?: (...args: unknown[]) => void]) => void;
    "room_join": (...args: [...[player_id: number, room_id: number], ack?: (...args: unknown[]) => void]) => void;
    "room_leave": (...args: [...[player_id: number, room_id: number], ack?: (...args: unknown[]) => void]) => void;
    "room_settings": (...args: [...[settings: RoomSettings], ack?: (...args: unknown[]) => void]) => void;
    "start_game": (...args: [...[start: StartGame], ack?: (...args: unknown[]) => void]) => void;
    "switch_to_game": (...args: [...[start: StartGame], ack?: (...args: unknown[]) => void]) => void;
  }
  export interface ServerToClientEvents {
    "error": (...args: [...[string], ack?: (...args: unknown[]) => void]) => void;
    "gamestate": (...args: [...[GameState], ack?: (...args: unknown[]) => void]) => void;
    "import_map": (...args: [...[ExportedMap], ack?: (...args: unknown[]) => void]) => void;
    "load_background": (...args: [...[string] | [], ack?: (...args: unknown[]) => void]) => void;
    "lobby": (...args: [...[RootLobbyPayloadArgument1], ack?: (...args: unknown[]) => void]) => void;
  }
}
