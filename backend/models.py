from dataclasses import dataclass
from enum import Enum
from typing import Self

from pydantic import BaseModel, StrictInt

SHOW_MISTER_X_ROUNDS = [4, 9, 14, 19]


class ChatMessage(BaseModel):
    sender: str
    content: str


class Status(Enum):
    Open = "lobby"
    InProgress = "laufend"
    Ended = "beendet"
    Aborted = "abgebrochen"


class EndCause(Enum):
    MisterXCaught = "gefangen"
    MisterXBlocked = "mr_x_blockiert"
    MisterXEscaped = "mr_x_entkommen"
    DetectivesBlocked = "detektive_blockiert"


class Phase(Enum):
    MisterX = "mister_x"
    Detectives = "detektive"


class Role(Enum):
    MisterX = "mister_x"
    Detective = "detektiv"


class PlayerType(Enum):
    Player = "spieler"
    Bobby = "bobby"
    Spectator = "zuschauer"


# Advertised game in main lobby
class GameInfo(BaseModel):
    room_id: int
    creator_name: str
    map_id: int
    map_name: str
    map_dimensions: list[int]
    status: Status
    current_round: int | None  # None for Phase.Open | Phase.Starting
    current_phase: Phase | None  # None for Phase.Open | Phase.Starting
    end_cause: EndCause | None
    players: int | None  # None for Phase.Ended
    max_players: int


class MapNode(BaseModel):
    node_id: int
    number: int
    position_x: float
    position_y: float


class Connection(BaseModel):
    connection_id: int
    from_node_id: int
    to_node_id: int
    vehicle_id: int
    via: list[int]


@dataclass(frozen=True)
class Vehicle(BaseModel):
    vehicle_id: int
    name: str


class Ticket(BaseModel):
    ticket_type_id: int
    name: str
    count: int
    allowed_vehicles: list[Vehicle]


class Player(BaseModel):
    player_id: int  # teilnehmer.id
    name: str  # benutzer.benutzername
    player_type: PlayerType
    role: Role | None  # None for spectators
    tickets: list[Ticket]  # Remaining tickets per vehicle; empty for spectators
    starting_node: int | None  # None for spectators
    current_node: int | None  # None for spectators
    turn_order: int | None  # None for spectators

    def get_ticket(self, ticket_type_id: int) -> Ticket | None:
        return next([t for t in self.tickets if t.ticket_type_id == ticket_type_id])

    def move(self, to_node_id: int, ticket: Ticket):
        if ticket is not None:
            ticket.count -= 1
        self.current_node = to_node_id


# State of an active game
class GameState(BaseModel):
    info: GameInfo
    active_player: int | None
    players: list[Player]  # Players with their respective role tickets and nodes
    nodes: list[MapNode]  # All nodes which make up the map
    connections: list[Connection]  # Connections between nodes
    vehicles: list[Vehicle]  # All used vehicles for this map
    mister_x_moves: list[str] = []  # All Mr. X moves
    mister_x_revealed_positions: dict[int, int] | None = None

    def get_mister_x(self) -> Player | None:
        return next((p for p in self.players if p.role == Role.MisterX), None)

    def get_detectives(self) -> list[Player]:
        return [p for p in self.players if p.role == Role.Detective]

    def get_player(self, player_id: int) -> Player | None:
        return next((p for p in self.players if p.player_id == player_id), None)

    def get_active_player(self) -> Player | None:
        return next(
            (p for p in self.players if p.turn_order == self.active_player), None
        )

    def get_vehicle(self, vehicle_id: int) -> Vehicle | None:
        return next((v for v in self.vehicles if v.vehicle_id == vehicle_id), None)

    def get_connections(self, from_node_id: int, to_node_id: int) -> list[Connection]:
        return [
            c
            for c in self.connections
            if (c.from_node_id == from_node_id and c.to_node_id == to_node_id)
            or (c.from_node_id == to_node_id and c.to_node_id == from_node_id)
        ]

    def set_next_player_active(self):
        max_turn_order = max(
            p.turn_order for p in self.players if p.turn_order is not None
        )

        if self.active_player == max_turn_order:
            self.info.current_round += 1
            self.active_player = 1
        else:
            self.active_player += 1

    def player_can_take_connection(
        self,
        conn: Connection,
        player: Player,
        selected_ticket: Ticket | None,
    ) -> Ticket | None:
        dst = (
            conn.from_node_id
            if player.current_node == conn.to_node_id
            else conn.to_node_id
        )

        dst_open = all(
            p.current_node != dst
            or (p.role == Role.MisterX and player.role == Role.Detective)
            for p in self.players
        )

        legal_tickets = [
            t
            for t in player.tickets
            if (
                conn.vehicle_id in [v.vehicle_id for v in t.allowed_vehicles]
                or len(t.allowed_vehicles) == 0
            )
            and (t.count > 0)
        ]

        if selected_ticket is None:
            valid_ticket = next(
                iter(sorted(legal_tickets, key=lambda t: t.count, reverse=True)), None
            )
        else:
            selected_ticket = next(
                (
                    t
                    for t in legal_tickets
                    if t.ticket_type_id == selected_ticket.ticket_type_id
                ),
                None,
            )
            valid_ticket = (
                selected_ticket
                if selected_ticket and selected_ticket.count > 0
                else None
            )

        if dst_open and valid_ticket is not None:
            return valid_ticket
        else:
            return None

    # Gets all legal moves per player as a dict indexed by player ID
    def get_legal_moves_per_player(self) -> dict:
        print(self.players)
        return {
            p.player_id: GameState.filter_player_pos(
                GameState.reverse_conns(
                    GameState.get_ticket_connections(self.connections, p), p
                ),
                self.players,
            )
            for p in self.players
        }

    # Filter available connections based on held tickets
    def get_ticket_connections(
        conns: list[Connection], player: Player
    ) -> list[Connection]:
        if player.player_type == PlayerType.Bobby:
            return [
                c
                for c in conns
                if (
                    c.from_node_id == player.current_node
                    or c.to_node_id == player.current_node
                )
                and c.vehicle_id != 4  # Schwarze Route
            ]

        player_vehicles = {
            v.vehicle_id
            for t in player.tickets
            for v in t.allowed_vehicles
            if t.count > 0
        }
        return [
            c
            for c in conns
            if c.vehicle_id in player_vehicles
            and (  # connections starts from or points to player.current_node
                c.from_node_id == player.current_node
                or c.to_node_id == player.current_node
            )
        ]

    # Reverse connection pointing towards instead of away from player.current_node
    def reverse_conns(conns: list[Connection], player: Player) -> list[Connection]:
        return [
            Connection(
                connection_id=c.connection_id,
                vehicle_id=c.vehicle_id,
                from_node_id=c.from_node_id
                if c.from_node_id == player.current_node
                else c.to_node_id,
                to_node_id=c.to_node_id
                if c.from_node_id == player.current_node
                else c.from_node_id,
                via=c.via,
            )
            for c in conns
        ]

    # Filter connections ending on nodes blocked by players
    def filter_player_pos(
        conns: list[Connection], players: list[Player]
    ) -> list[Connection]:
        player_positions = [p.current_node for p in players]
        return [c for c in conns if c.to_node_id not in player_positions]

    # Returns a masked copy redacting any non-public game information
    def masked(self, is_start_new_round: bool) -> Self:
        masked = self.model_copy()
        masked.players = [p.model_copy() for p in self.players]
        active_player = masked.get_active_player()

        mister_x = masked.get_mister_x()

        # Should only be true for empty rooms during lobby
        if mister_x is None or active_player is None:
            return masked

        if masked.info.status != Status.Ended:
            mister_x.starting_node = None

        if not (
            is_start_new_round and masked.info.current_round in SHOW_MISTER_X_ROUNDS
        ):
            mister_x.current_node = None

        return masked


class Move(BaseModel):
    player_id: int
    game_id: int
    from_node: int
    to_node: int
    ticket: Ticket | None


class StartGame(BaseModel):
    player_id: int
    game_id: int


class ChooseRole(BaseModel):
    player_id: int
    game_id: int
    role: Role | None


class ExportedMap(BaseModel):
    name: str
    dimensions: list[float]
    nodes: list[MapNode]
    connections: list[Connection]
    vehicles: list[Vehicle]
    background: bytes | None


class RoomSettings(BaseModel):
    player_id: int
    game_id: int
    map_id: int
    max_players: int


class Feedback(BaseModel):
    player_id: int
    game_id: int
    standard_answers: dict[int, StrictInt]
    free_text_answers: dict[int, str] | None = None
