import itertools
import os

import psycopg
from models import *
from psycopg.cursor import Cursor


def cleanup_truncate():
    dbname = os.getenv("POSTGRES_DB")
    superpassword = os.getenv("POSTGRES_PASSWORD")
    conninfo = f"host=database port=5432 dbname={dbname} user=postgres password={superpassword}"

    with psycopg.connect(conninfo) as conn:
        cursor = conn.cursor()
        cursor.execute(
            t"""
                TRUNCATE benutzer, partie, teilnehmer, ticketbestand, ticketverbrauch, spielzug
                        RESTART IDENTITY
                        CASCADE;
            """
        )


def cleanup_ended_games(cursor: Cursor):
    cursor.execute(
        t"""
            DELETE FROM partie AS p
            WHERE p.status IN ('beendet', 'abgebrochen');
        """
    )


def get_background(cursor: Cursor, map_id: int) -> bytes:
    row = cursor.execute(
        t"""
            SELECT data 
            FROM karte
            JOIN hintergrund ON karte.id_hintergrund = hintergrund.id
            WHERE karte.id = {map_id};
        """
    ).fetchone()

    background = row[0] if row else None
    return background


def get_all_segements(
    connections: list[Connection],
) -> list[(int, int, int, bool, bool)]:
    segments = []
    for c in connections:
        nodes = [c.from_node_id]
        nodes.extend(c.via)
        nodes.append(c.to_node_id)

        for from_node_id, to_node_id in itertools.pairwise(nodes):
            stop_from = from_node_id == c.from_node_id
            stop_to = to_node_id == c.to_node_id
            segments.append(
                (from_node_id, to_node_id, c.vehicle_id, stop_from, stop_to)
            )

    return segments


def get_last_move_ticket_name(cursor: Cursor, round: int, player_id: int) -> str:
    row = cursor.execute(
        t"""
        WITH max_ticket_use_id(id) AS (
            SELECT MAX(t.id)
            FROM ticketverbrauch as t
            JOIN spielzug AS s ON t.id_spielzug = s.id 
            WHERE 
                id_teilnehmer = {player_id} AND
                runde = {round}
        )

        SELECT ta.name
            FROM max_ticket_use_id
            JOIN ticketverbrauch AS tv ON max_ticket_use_id.id = tv.id
            JOIN ticketart AS ta ON tv.id_ticketart = ta.id;
        """
    ).fetchone()

    last_move_ticket_name = row[0] if row else None
    return last_move_ticket_name


def get_mister_x_moves(cursor: Cursor, game_id: int) -> list[tuple[int, str]]:
    rows = cursor.execute(
        t"""
        SELECT s.runde, ta.name
        FROM spielzug AS s
        JOIN teilnehmer AS t ON s.id_teilnehmer = t.id
        JOIN ticketverbrauch AS tv ON tv.id_spielzug = s.id
        JOIN ticketart AS ta ON tv.id_ticketart = ta.id
        WHERE t.id_partie = {game_id} AND t.spielerrolle = 'mister_x'
        ORDER BY s.runde, s.id;
        """
    ).fetchall()

    return rows


def get_mister_x_revealed_positions(
    cursor: Cursor, gamestate: GameState
) -> tuple[dict[int, int], bool]:
    mister_x = gamestate.get_mister_x()

    if mister_x is None or mister_x.starting_node is None:
        return {}, False

    rows = cursor.execute(
        t"""
        SELECT runde, id_verbindung
        FROM spielzug
        WHERE id_teilnehmer = {mister_x.player_id}
        ORDER BY runde, id;
        """
    ).fetchall()

    current_round = gamestate.info.current_round

    is_start_new_round = (
        gamestate.info.status == Status.InProgress
        and gamestate.active_player == 1
        and not any(round == current_round for round, _ in rows)
    )

    current_node = mister_x.starting_node
    revealed_positions = {}

    for round, connection_id in rows:
        if round in SHOW_MISTER_X_ROUNDS:
            revealed_positions.setdefault(round, current_node)

        next_nodes = {
            c.to_node_id if c.from_node_id == current_node else c.from_node_id
            for c in gamestate.connections
            if c.connection_id == connection_id
            and current_node in (c.from_node_id, c.to_node_id)
        }

        if len(next_nodes) != 1:
            return {}, False

        current_node = next_nodes.pop()

    if current_node != mister_x.current_node:
        return {}, False

    if is_start_new_round and current_round in SHOW_MISTER_X_ROUNDS:
        revealed_positions.setdefault(current_round, current_node)

    return revealed_positions, is_start_new_round


def insert_new_player(cursor: Cursor, player_name: str) -> int:
    row = cursor.execute(
        t"""
        INSERT INTO benutzer (benutzername) 
        VALUES ({player_name}) 
        returning id;
        """
    ).fetchone()

    player_id = row[0] if row else None
    assert player_id is not None, f"Failed to insert new player with name {player_name}"

    return player_id


def get_player_id(cursor: Cursor, player_name: str) -> int | None:
    row = cursor.execute(
        t"""
        SELECT b.id
        FROM benutzer as b 
        WHERE b.benutzername = {player_name}; 
        """
    ).fetchone()

    player_id = row[0] if row else None

    return player_id


def get_player_name_by_user_id(cursor: Cursor, user_id: int) -> str:
    row = cursor.execute(
        t"""
        SELECT b.benutzername
        FROM benutzer as b 
        WHERE b.id = {user_id}; 
        """
    ).fetchone()

    player_name = row[0] if row else None
    assert player_name is not None, f"Failed to get player name for use ID {user_id}"

    return player_name


def get_player_name_by_player_id(cursor: Cursor, player_id: int) -> str:
    row = cursor.execute(
        t"""
        SELECT b.benutzername
        FROM teilnehmer as t
        JOIN benutzer as b on t.id_benutzer = b.id 
        WHERE t.id = {player_id}; 
        """
    ).fetchone()

    player_name = row[0] if row else None
    assert player_name is not None, f"Failed to get player name for use ID {player_id}"

    return player_name


def get_game_infos(cursor: Cursor, game_ids: list[int] | None = None) -> list[GameInfo]:
    if game_ids is None:
        rows = cursor.execute(
            t"""
            SELECT id 
            FROM partie;
            """
        ).fetchall()
        game_ids = [row[0] for row in rows]

    rows = cursor.execute(
        t"""
        WITH anzahl_teilnehmer(id_partie, anzahl) AS (
            SELECT t.id_partie, COUNT(t.id)
            FROM teilnehmer as t
            WHERE t.teilnehmertyp = 'spieler'
            GROUP BY t.id_partie
        )

        SELECT p.id, b.benutzername, k.name, k.breite, k.hoehe, p.status, p.ende_grund, COALESCE(t.anzahl, 0), p.aktuelle_runde, p.aktuelle_phase, p.id_karte, p.max_spieler
        FROM partie AS p
        JOIN karte AS k ON k.id = id_karte
        JOIN benutzer AS b ON p.id_benutzer = b.id
        LEFT JOIN anzahl_teilnehmer AS t ON t.id_partie = p.id
        WHERE p.id = ANY({game_ids});
        """
    ).fetchall()

    infos = [
        GameInfo(
            room_id=r[0],
            creator_name=r[1],
            map_name=r[2],
            map_dimensions=[r[3], r[4]],
            status=r[5],
            end_cause=r[6],
            players=r[7],
            current_round=r[8],
            current_phase=r[9],
            map_id=r[10],
            max_players=r[11],
        )
        for r in rows
    ]

    return infos


def get_gamestate(cursor: Cursor, game_id: int) -> GameState:
    map_id = get_map_id(cursor, game_id)

    # Get active player
    row = cursor.execute(
        t"""
        SELECT aktuelle_reihenfolge
        FROM partie
        WHERE partie.id = {game_id};
        """
    ).fetchone()

    active_player = row[0] if row else None

    # Get all nodes and connections for map
    nodes = get_map_nodes(cursor, map_id)
    connections = get_map_connections(cursor, map_id)

    # Get allowed vehicles per ticket
    rows = cursor.execute(
        t"""
        SELECT ticketart.id, ticketart.name, verkehrsmittel.id, verkehrsmittel.name
        FROM ticketart
        RIGHT JOIN verkehrsmittel ON ticketart.id_verkehrsmittel = verkehrsmittel.id
        ORDER BY ticketart.id;
        """
    ).fetchall()

    tickets_dict = {
        ticket_type_id: {  # Set
            Vehicle(vehicle_id=vehicle_id, name=vehicle_name)
        }
        for (ticket_type_id, ticket_name, vehicle_id, vehicle_name) in rows
    }

    all_vehicles = sorted(
        {Vehicle(vehicle_id=vid, name=name) for (_, _, vid, name) in rows},
        key=lambda v: v.vehicle_id,
    )

    # Get per-player status
    rows = cursor.execute(
        t"""
        SELECT teilnehmer.id, benutzername, id_ticketart, ticketart.name, anzahl, verkehrsmittel.name, teilnehmertyp, spielerrolle, id_startknoten, id_aktueller_knoten, reihenfolge
        FROM teilnehmer
        LEFT JOIN benutzer ON teilnehmer.id_benutzer = benutzer.id 
        LEFT JOIN ticketbestand ON ticketbestand.id_teilnehmer = teilnehmer.id
        LEFT JOIN ticketart ON ticketart.id = id_ticketart
        LEFT JOIN verkehrsmittel ON ticketart.id_verkehrsmittel = verkehrsmittel.id
        WHERE id_partie = {game_id}
        ORDER BY teilnehmer.id ASC, id_ticketart;
        """
    ).fetchall()

    bobby_names = iter([f"Bobby {i}" for i in range(1, 5)])

    # Initialize per-player dict
    player_dict = {
        r[0]: {
            "name": r[1] if r[1] else next(bobby_names),
            "player_type": r[6],
            "role": r[7],
            "start": r[8],
            "current": r[9],
            "turn_order": r[10],
            "tickets": [],
        }
        for r in rows
    }

    # Populate tickets per human player
    for r in rows:
        if r[6] == "bobby" or r[2] is None:
            continue

        player_dict[r[0]]["tickets"].append(
            Ticket(
                ticket_type_id=r[2],
                name=r[3],
                count=r[4],
                allowed_vehicles=list(
                    tickets_dict.get(
                        r[2], all_vehicles
                    )  # Get full vehicles list for tickets with no vehicle restriction
                ),
            )
        )

    players = [
        Player(
            player_id=k,
            name=v["name"],
            player_type=v["player_type"],
            role=v["role"],
            tickets=v["tickets"],
            starting_node=v["start"],
            current_node=v["current"],
            turn_order=v["turn_order"],
        )
        for (k, v) in player_dict.items()
    ]

    info = get_game_infos(cursor, [game_id])[0]

    mister_x_moves = [
        f"{runde} - {ticket}" for runde, ticket in get_mister_x_moves(cursor, game_id)
    ]

    gamestate = GameState(
        info=info,
        active_player=active_player,
        players=players,
        nodes=nodes,
        connections=connections,
        vehicles=all_vehicles,
        mister_x_moves=mister_x_moves,
    )

    return gamestate


def set_gamestate(
    cursor: Cursor,
    gamestate: GameState,
    active_player: Player,
    connection: Connection,
    ticket: Ticket,
    current_round: int,
    winner: str,
):
    cursor.execute(
        t"""
        UPDATE teilnehmer
        SET id_aktueller_knoten = {active_player.current_node}
        WHERE id = {active_player.player_id};
        """
    )

    if ticket:
        cursor.execute(
            t"""
            UPDATE ticketbestand
            SET anzahl = {ticket.count}
            WHERE 
                id_teilnehmer = {active_player.player_id} AND
                id_ticketart = {ticket.ticket_type_id};
            """
        )

    row = cursor.execute(
        t"""
        INSERT INTO spielzug(id_teilnehmer, id_verbindung, zugnummer, runde)
        VALUES (
            {active_player.player_id}, {connection.connection_id}, {active_player.turn_order}, {current_round}
        )
        RETURNING id;
        """
    ).fetchone()
    turn_id = row[0] if row else None
    assert turn_id is not None, "Failed to insert move into move history"

    if ticket:
        cursor.execute(
            t"""
            INSERT INTO ticketverbrauch(id_spielzug, id_ticketart)
            VALUES (
                {turn_id}, {ticket.ticket_type_id}
            );
            """
        )

    status = gamestate.info.status.value if gamestate.info.status else None
    phase = gamestate.info.current_phase.value if gamestate.info.current_phase else None
    end_cause = gamestate.info.end_cause.value if gamestate.info.end_cause else None

    cursor.execute(
        t"""
        UPDATE partie
        SET 
            status = {status},
            aktuelle_runde = {gamestate.info.current_round},
            aktuelle_phase = {phase},
            aktuelle_reihenfolge = {gamestate.active_player},
            gewinner = {winner},
            ende_grund = {end_cause}
        WHERE id = {gamestate.info.room_id};
        """
    )


def get_map_id(cursor: Cursor, game_id: int) -> int:
    row = cursor.execute(
        t"""
        SELECT id_karte
        FROM partie
        WHERE partie.id = {game_id};
        """
    ).fetchone()

    map_id = row[0] if row else None

    assert map_id is not None, f"No map ID found for game id {game_id}"

    return map_id


def get_map_nodes(cursor: Cursor, map_id: int) -> list[MapNode]:
    rows = cursor.execute(
        t"""
        SELECT knoten.id, nummer, position_x, position_y
        FROM knoten
        WHERE knoten.id_karte = {map_id}
        ORDER BY knoten.id;
        """
    ).fetchall()

    nodes = [
        MapNode(
            node_id=node_id,
            number=number,
            position_x=pos_x,
            position_y=pos_y,
        )
        for (node_id, number, pos_x, pos_y) in rows
    ]

    assert len(nodes) != 0, f"No map nodes found for map id {map_id}"

    return nodes


def get_map_vehicles(cursor: Cursor, map_id: int) -> list[Vehicle]:
    rows = cursor.execute(
        t"""
        SELECT verkehrsmittel.id, verkehrsmittel.name
        FROM karte
        JOIN knoten ON karte.id = knoten.id_karte
        JOIN verbindung AS v ON knoten.id = v.id_startknoten
        JOIN verkehrsmittel ON v.id_verkehrsmittel = verkehrsmittel.id
        WHERE knoten.id_karte = {map_id}
        ORDER BY verkehrsmittel.id;
        """
    ).fetchall()

    vehicles = [
        Vehicle(
            vehicle_id=vid,
            name=name,
        )
        for (vid, name) in rows
    ]

    assert len(vehicles) != 0, f"Keine Verkehrsmittel für Karte {map_id} gefunden"

    return vehicles


def get_map_connections(cursor, map_id) -> list[Connection]:
    rows = cursor.execute(
        t"""
        WITH RECURSIVE complete_line AS (
            SELECT v.id AS vid, v.id AS cid, v.id_startknoten, CAST(NULL as int) as via, v.id_zielknoten, v.halt_start, v.halt_ziel, v.id_verkehrsmittel
            FROM verbindung as v
            WHERE v.halt_start = TRUE

            UNION ALL

            SELECT v.id AS vid, cl.cid, cl.id_startknoten, v.id_startknoten, v.id_zielknoten, cl.halt_start, v.halt_ziel, v.id_verkehrsmittel
            FROM verbindung as v
            JOIN complete_line as cl ON
                cl.id_zielknoten = v.id_startknoten AND
                cl.id_verkehrsmittel = v.id_verkehrsmittel
            WHERE v.halt_start = FALSE
        )

        SELECT cl.vid, cl.cid, cl.id_startknoten, cl.via, cl.id_zielknoten, cl.id_verkehrsmittel
        FROM knoten
        JOIN complete_line AS cl ON knoten.id = cl.id_startknoten
        WHERE 
            knoten.id_karte = {map_id} AND
            cl.halt_start = TRUE
        ORDER BY cl.vid;
        """
    ).fetchall()

    vias = {}
    for vid, cid, from_node, via, to_node, vehicle in rows:
        vias.setdefault(cid, [])
        if via:
            vias[cid].append(via)

    connections = [
        Connection(
            connection_id=cid,
            from_node_id=from_node,
            to_node_id=to_node,
            vehicle_id=vehicle,
            via=vias[cid],
        )
        for vid, cid, from_node, via, to_node, vehicle in rows
        if from_node not in vias[cid] and to_node not in vias[cid]
    ]

    return connections


def get_player_infos(
    cursor: Cursor, game_id: int, player_ids: list[int] | None = None
) -> list[Player]:
    rows = cursor.execute(
        t"""
        WITH player_tickets(player_id, tickets) AS (
            SELECT 
        )

        SELECT id, benutzername, teilnehmertyp, spielerrolle, id_aktueller_knoten, teilnehmertyp, aktiv, reihenfolge
        FROM teilnehmer as t
        WHERE id_partie = {self.move.game_id};
        """
    ).fetchall()

    player_ids = [
        Player(
            player_id=r[0],
            name=r[1],
            player_type=r[2],
            role=r[3],
            tickets=r[4],
            starting_node=r[5],
            current_node=r[6],
            turn_order=r[7],
        )
        for r in rows
    ]

    return player_ids
