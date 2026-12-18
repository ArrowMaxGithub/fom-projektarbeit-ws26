from better_profanity import profanity
from helpers import *
from models import *
from psycopg import Connection as DBConnection
from psycopg.types.json import Jsonb
from pydantic_socketio import FastAPISocketIO

profanity.load_censor_words()


class Query:
    # conn: PostgreSQL-connection
    # sid: Socket ID of the calling client
    # input: Any pydantic input model from models.py
    def __init__(self, conn: DBConnection, sid, *input): ...

    # sio: Socket.IO Server
    async def fullfill(self, sio: FastAPISocketIO): ...


class LoginQuery(Query):
    # Queries are constructed using SQL-transactions
    # On any encountered exception inside the transaction block, the transaction is rolled back
    def __init__(self, conn: DBConnection, sid, player_name: str):
        self.sid = sid
        self.player_name = (
            None if profanity.contains_profanity(player_name) else player_name
        )
        self.player_id = None
        self.game_infos = []

        assert self.player_name is not None, "Offensive username"

        # Transacton block start
        with conn.transaction():
            cursor = conn.cursor()
            # Get existing player by name
            self.player_id = get_player_id(cursor, player_name)

            # Or insert new player
            # If this failed (e.g. username already taken), the transaction would be rolled back and no changes would be written to the database
            if self.player_id is None:
                self.player_id = insert_new_player(cursor, player_name)

            self.game_infos = get_game_infos(cursor)

    # Only called if the constructor (and thus all SQL-transactions) succeed
    async def fullfill(self, sio: FastAPISocketIO):
        await sio.enter_room(self.sid, "lobby")
        await sio.emit("lobby", self.game_infos)

        # Events can pass responses back to the user as ACK
        return self.player_id


class LogoutQuery(Query):
    def __init__(self, conn: DBConnection, sid, user_id: int):
        self.sid = sid
        self.user_id = user_id
        self.player_name = None

        with conn.transaction():
            cursor = conn.cursor()
            self.player_name = get_player_name_by_user_id(cursor, user_id)

    async def fullfill(self, sio: FastAPISocketIO): ...


class ChatQuery(Query):
    def __init__(self, sid, message: ChatMessage):
        self.sid = sid
        self.message = message

    async def fullfill(self, sio: FastAPISocketIO):
        if len(self.message.content) > 300:
            return False

        rooms = sio.rooms(self.sid)
        await sio.emit("chat", self.message, room=rooms)
        return True


class RoomJoinQuery(Query):
    def __init__(self, conn: DBConnection, sid, user_id: int, room_id: int):
        self.sid = sid
        self.user_id = user_id
        self.room_id = room_id
        self.player_name = None
        self.player_id = None
        self.gamestate = None
        self.background = None
        self.is_mister_x = False
        self.is_start_new_round = False

        with conn.transaction():
            cursor = conn.cursor()
            self.player_name = get_player_name_by_user_id(cursor, user_id)

            # Insert joining player as spectator; do nothing if player already is part of this game
            cursor.execute(
                t"""
                    INSERT INTO teilnehmer(id_benutzer, id_partie, teilnehmertyp, spielerrolle, aktiv)
                    VALUES (
                        {user_id}, {room_id}, 'zuschauer', NULL, FALSE
                    )
                    ON CONFLICT (id_benutzer, id_partie)
                    DO NOTHING;
                """
            )
            row = cursor.execute(
                t"""
                    SELECT id 
                    FROM teilnehmer
                    WHERE 
                        id_benutzer = {user_id} AND
                        id_partie = {room_id};
                """
            ).fetchone()
            self.gamestate = get_gamestate(cursor, room_id)
            self.background = get_background(cursor, self.gamestate.info.map_id)
            self.player_id = row[0] if row else None
            if self.player_id is not None:
                player = self.gamestate.get_player(self.player_id)
                self.is_mister_x = player.role == Role.MisterX if player else False

            (
                self.gamestate.mister_x_revealed_positions,
                self.is_start_new_round,
            ) = get_mister_x_revealed_positions(cursor, self.gamestate)

    async def fullfill(self, sio: FastAPISocketIO):
        if self.player_id is None:
            await sio.emit(
                "error",
                data=f"Failed to insert player with user {self.user_id} into room {self.room_id}",
                to=self.sid,
            )
            return None

        room = str(self.room_id)
        await sio.enter_room(self.sid, room)
        await sio.leave_room(self.sid, "lobby")

        # Only Mister-X gets the full gamestate
        if self.is_mister_x:
            await sio.emit(event="gamestate", data=self.gamestate, to=self.sid)

        # All other players only get the masked gamestate
        await sio.emit(
            event="gamestate",
            room=room,
            data=self.gamestate.masked(self.is_start_new_round),
            skip_sid=self.sid if self.is_mister_x else None,
        )

        if self.background:
            await sio.emit(event="load_background", to=self.sid, data=self.background)

        return self.player_id


class RoomLeaveQuery(Query):
    def __init__(self, conn: DBConnection, sid, user_id: int, room_id: int):
        self.sid = sid
        self.user_id = user_id
        self.room_id = room_id
        self.player_name = None
        self.room_deleted = False
        self.gamestate = None
        self.room_deleted = False

        with conn.transaction():
            cursor = conn.cursor()
            self.player_name = get_player_name_by_user_id(cursor, user_id)

            cursor.execute(
                t"""
                    DELETE FROM teilnehmer
                    WHERE id_benutzer = {user_id}
                    AND id_partie = {room_id}
                    AND aktiv = FALSE;
                """
            )

            # Delete room if the host leaves it while it is still in editor mode
            row = cursor.execute(
                t"""
                    Delete FROM partie
                    WHERE id = {room_id} AND id_benutzer = {user_id} AND status = 'lobby'
                    RETURNING id;
                """
            ).fetchone()
            self.room_deleted = row is not None

            cursor.execute(
                t"""
                    DELETE FROM teilnehmer
                    WHERE id_benutzer = {user_id}
                    AND id_partie = {room_id}
                    AND aktiv = FALSE;
                """
            )

            self.game_infos = get_game_infos(cursor)
            if any(info.room_id == room_id for info in self.game_infos):
                self.gamestate = get_gamestate(cursor, room_id)
                (
                    self.gamestate.mister_x_revealed_positions,
                    self.is_start_new_round,
                ) = get_mister_x_revealed_positions(cursor, self.gamestate)

    async def fullfill(self, sio: FastAPISocketIO):
        room = str(self.room_id)

        await sio.leave_room(self.sid, room)
        await sio.enter_room(self.sid, "lobby")
        await sio.emit("lobby", self.game_infos, to=self.sid)
        if self.gamestate is not None:
            await sio.emit(
                event="gamestate",
                room=room,
                skip_sid=self.sid,
                data=self.gamestate.masked(self.is_start_new_round),
            )
        if self.room_deleted:
            await sio.emit("lobby", self.game_infos, room=room)
            await sio.emit("lobby", self.game_infos, room="lobby", skip_sid=self.sid)

        return True


class RoomCreateQuery(Query):
    def __init__(self, conn: DBConnection, sid, user_id: int):
        self.sid = sid
        self.room_id = None
        self.game_infos = []

        with conn.transaction():
            cursor = conn.cursor()
            row = cursor.execute(
                t"""
                    INSERT INTO partie(id_benutzer, id_karte)
                    SELECT {user_id}, k.id
                    FROM karte AS k
                    WHERE EXISTS (
                        SELECT 1
                        FROM knoten
                        WHERE knoten.id_karte = k.id
                    )
                    ORDER BY k.name, k.version
                    LIMIT 1
                    RETURNING id;
                """
            ).fetchone()
            if row is None:
                raise ValueError("Es ist keine Karte vorhanden.")
            self.room_id = row[0] if row else None
            self.game_infos = get_game_infos(cursor)

    async def fullfill(self, sio: FastAPISocketIO):
        if self.room_id is None:
            await sio.emit("error", data="Failed to create room", to=self.sid)
            return None

        await sio.emit("lobby", self.game_infos, room="lobby")

        return self.room_id


class RoomDeleteQuery(Query):
    def __init__(self, conn: DBConnection, sid, user_id: int, room_id: int):
        self.room_id = room_id
        self.game_infos = []

        with conn.transaction():
            cursor = conn.cursor()

            row = cursor.execute(
                t"""
                    DELETE FROM partie
                    WHERE id = {room_id} AND id_benutzer = {user_id}
                    RETURNING id;
                """
            ).fetchone()
            if row is None:
                raise ValueError("Nur der Ersteller kann einen Raum löschen.")

            self.game_infos = get_game_infos(cursor)

    async def fullfill(self, sio: FastAPISocketIO):
        await sio.emit("lobby", self.game_infos, room="lobby")
        await sio.emit("lobby", self.game_infos, room=str(self.room_id))

        return True


class RoomSettingsQuery(Query):
    def __init__(self, conn: DBConnection, sid, settings: RoomSettings):
        self.settings = settings
        self.gamestate = None
        self.background = None

        with conn.transaction():
            cursor = conn.cursor()

            cursor.execute(
                t"""
                    SELECT p.status
                    FROM partie AS p
                    JOIN teilnehmer AS t ON t.id_partie = p.id AND t.id_benutzer = p.id_benutzer
                    WHERE p.id = {settings.game_id} AND t.id = {settings.player_id}
                    FOR UPDATE OF p;
                """
            )

            game = cursor.fetchone()

            if game is None:
                raise ValueError("Nur der Host kann die Raumeinstellungen ändern.")

            if game[0] != Status.Open.value:
                raise ValueError("Raumeinstellungen nur im Editor-Modus änderbar")

            if not 2 <= settings.max_players <= 6:
                raise ValueError("Spieleranzahl muss zwischen 2 und 6 liegen.")

            cursor.execute(
                t"""
                    UPDATE partie
                    SET id_karte = {settings.map_id}, max_spieler = {settings.max_players}
                    WHERE id = {settings.game_id};
                """
            )

            self.gamestate = get_gamestate(cursor, settings.game_id)
            self.background = get_background(cursor, settings.map_id)

    async def fullfill(self, sio: FastAPISocketIO):
        await sio.emit("gamestate", self.gamestate, room=str(self.settings.game_id))
        if self.background:
            await sio.emit(
                "load_background", room=str(self.settings.game_id), data=self.background
            )

        return True


class SwitchToGameQuery(Query):
    def __init__(self, conn: DBConnection, sid, start: StartGame):
        self.start = start
        self.gamestate = None
        self.game_infos = []

        with conn.transaction():
            cursor = conn.cursor()

            cursor.execute(
                t"""
                    SELECT p.status
                    FROM partie AS p
                    JOIN teilnehmer AS t ON t.id_partie = p.id AND t.id_benutzer = p.id_benutzer
                    WHERE p.id = {start.game_id} AND t.id = {start.player_id}
                    FOR UPDATE OF p;
                """
            )

            game = cursor.fetchone()

            if game is None:
                raise ValueError("Nur der Host kann die Partie festlegen.")

            if game[0] != Status.Open.value:
                raise ValueError("Partie ist nicht im Editor-Modus.")

            cursor.execute(
                t"""
                    UPDATE partie
                    SET status = 'laufend'
                    WHERE id = {start.game_id};
                """
            )

            self.gamestate = get_gamestate(cursor, start.game_id)
            self.game_infos = get_game_infos(cursor)

    async def fullfill(self, sio: FastAPISocketIO):
        await sio.emit("gamestate", self.gamestate, room=str(self.start.game_id))
        await sio.emit("lobby", self.game_infos, room="lobby")

        return True


class ListMapsQuery(Query):
    def __init__(self, conn: DBConnection, sid):
        self.maps = []

        with conn.transaction():
            cursor = conn.cursor()
            self.maps = cursor.execute(
                t"""
                    SELECT k.id, k.name, k.version
                    FROM karte AS k
                    WHERE EXISTS (
                        SELECT 1
                        FROM knoten
                        WHERE knoten.id_karte = k.id
                    )
                    ORDER BY k.name, k.version;
                """
            ).fetchall()

    async def fullfill(self, sio: FastAPISocketIO):
        return [
            {"map_id": map_id, "name": name, "version": version}
            for map_id, name, version in self.maps
        ]


class MoveQuery(Query):
    def __init__(self, conn: DBConnection, sid, move: Move):
        self.sid = sid
        self.room = str(move.game_id)
        self.gamestate = None
        self.is_mister_x = False
        self.used_ticket_name = None
        self.is_start_new_round = False
        self.skipped_players = []

        with conn.transaction():
            cursor = conn.cursor()

            # Query current game state and check if game is active
            self.gamestate = get_gamestate(cursor, move.game_id)
            assert self.gamestate.info.status == Status.InProgress, (
                "Game is not in-play"
            )

            # `player` is the player submitting the move. This may be a human player's own move or a move submitted for a bobby.
            player = self.gamestate.get_player(move.player_id)
            active_player = self.gamestate.get_active_player()

            active_player_is_bobby = active_player.player_type == PlayerType.Bobby
            player_can_control_bobby = (
                active_player_is_bobby and player.role == Role.Detective
            )

            assert player is not None, f"Unknown player with ID: {move.player_id}"
            assert (
                player.turn_order == self.gamestate.active_player
                or player_can_control_bobby
            ), (
                f"It's not your turn. {self.gamestate.active_player} is active and you are {player.turn_order} in turn order"
            )
            assert player.role is not None, (
                f"You are not an active human player, You are {player.role}"
            )
            if self.gamestate.info.current_phase == "detektive":
                assert player.role == "detektiv", (
                    f"Detectives are active and you are a {player_role}"
                )
            elif self.gamestate.info.current_phase == "mister_x":
                assert player.role == "mister_x", (
                    f"Mister-X is active and you are a {player_role}"
                )
            assert active_player.current_node == move.from_node, (
                f"You cannot move from {move.from_node}. You are at {active_player.current_node}"
            )

            self.is_mister_x = active_player.role == Role.MisterX

            # Check if connection is valid for selected ticket
            connections = self.gamestate.get_connections(move.from_node, move.to_node)

            valid_ticket = None
            chosen_connection = None
            for c in connections:
                valid_ticket = self.gamestate.player_can_take_connection(
                    c, active_player, move.ticket
                )
                if valid_ticket or (
                    active_player.player_type == PlayerType.Bobby and c.vehicle_id != 4
                ):
                    chosen_connection = c
                    break

            assert chosen_connection is not None, (
                f"No connection available from {move.from_node} to {move.to_node} with any ticket"
            )

            self.used_ticket_name = valid_ticket.name if valid_ticket else "Bobbyticket"

            # Check if last move during this round was already a double-move
            # TODO: Checking against ticket name is quite brittle. Could be a database attribute instead.
            last_move = get_last_move_ticket_name(
                cursor, self.gamestate.info.current_round, move.player_id
            )
            if last_move == "Doppelzugticket":
                assert self.used_ticket_name != "Doppelzugticket", (
                    "Can't use double-moves twice in a row"
                )

            active_player.move(move.to_node, valid_ticket)

            winner = None
            mister_x_caught = False
            mister_x = self.gamestate.get_mister_x()
            detectives = self.gamestate.get_detectives()

            # Check if Mister-X was caught
            for d in detectives:
                if d.current_node == mister_x.current_node:
                    mister_x_caught = True
                    break

            current_round = self.gamestate.info.current_round

            # Check if Mister-X escaped
            mister_x_escaped = current_round == 22 and not mister_x_caught

            # TODO: Legal moves could be sent to clients directly instead of being recalculated by the frontend
            legal_moves = self.gamestate.get_legal_moves_per_player()

            mister_x_blocked = len(legal_moves[mister_x.player_id]) == 0
            detectives_blocked = all(
                len(legal_moves[d.player_id]) == 0 for d in detectives
            )

            # Update game status if game ended
            if mister_x_escaped:
                self.gamestate.info.end_cause = EndCause.MisterXEscaped
                winner = "mister_x"
            elif detectives_blocked:
                self.gamestate.info.end_cause = EndCause.DetectivesBlocked
                winner = "mister_x"
            elif mister_x_blocked:
                self.gamestate.info.end_cause = EndCause.MisterXBlocked
                winner = "detektive"
            elif mister_x_caught:
                self.gamestate.info.end_cause = EndCause.MisterXCaught
                winner = "detektive"

            if self.gamestate.info.end_cause:
                self.gamestate.info.status = Status.Ended

            # If game is still in progress, set next player active.
            # If this player was the last in the turn order: increment round
            # TODO: Checking against ticket name is quite brittle. Could be a database attribute instead.
            if (
                self.gamestate.info.status == Status.InProgress
                and self.used_ticket_name != "Doppelzugticket"
            ):
                self.gamestate.set_next_player_active()
                next_player = self.gamestate.get_active_player()
                while len(legal_moves[next_player.player_id]) == 0:
                    self.skipped_players.append(next_player)
                    self.gamestate.set_next_player_active()
                    next_player = self.gamestate.get_active_player()

            self.is_start_new_round = (
                self.gamestate.active_player == 1
                and self.used_ticket_name != "Doppelzugticket"
            )

            # Write new gamestate back to database
            set_gamestate(
                cursor=cursor,
                gamestate=self.gamestate,
                active_player=active_player,
                connection=chosen_connection,
                ticket=valid_ticket,
                current_round=current_round,
                winner=winner,
            )
            if self.is_mister_x:
                self.gamestate.mister_x_moves.append(
                    f"{current_round} - {self.used_ticket_name}"
                )

    async def fullfill(self, sio: FastAPISocketIO):
        # Inform skipped players
        if len(self.skipped_players) > 0:
            player_names = ", ".join([p.name for p in self.skipped_players])
            await sio.emit(
                event="chat",
                room=self.room,
                data={
                    "sender": "Server",
                    "content": f"Spieler {player_names} wurden übersprungen: Keine legalen Züge vorhanden",
                },
            )

        # Only Mister-X gets the full gamestate
        if self.is_mister_x:
            await sio.emit(
                event="gamestate", room=self.room, data=self.gamestate, to=self.sid
            )

        # All other players only get the masked gamestate
        await sio.emit(
            event="gamestate",
            room=self.room,
            data=self.gamestate.masked(self.is_start_new_round),
            skip_sid=self.sid
            if self.is_mister_x
            else None,  # Mister-X already got the full gamestate
        )

        # Check Gameover + Message
        if self.gamestate.info.status == Status.Ended:
            messages = {
                EndCause.MisterXCaught: "Detektive haben gewonnen! Mister X wurde gefangen.",
                EndCause.MisterXBlocked: "Detektive haben gewonnen! Mister X ist blockiert.",
                EndCause.MisterXEscaped: "Mister X hat gewonnen! Er ist entkommen.",
                EndCause.DetectivesBlocked: "Mister X hat gewonnen! Die Detektive sind blockiert.",
            }

            await sio.emit(
                event="chat",
                room=self.room,
                data={
                    "sender": "Server",
                    "content": messages[self.gamestate.info.end_cause],
                },
            )


class StartGameQuery(Query):
    def __init__(self, conn: DBConnection, sid, start: StartGame):
        self.start = start

        with conn.transaction():
            cursor = conn.cursor()

            # 1 Check game status and host
            cursor.execute(
                t"""
                    SELECT p.status, t.id, p.id_karte, b.benutzername, k.name, k.breite, k.hoehe, p.aktuelle_runde, p.max_spieler
                    FROM partie AS p
                    JOIN benutzer AS b ON b.id = p.id_benutzer 
                    JOIN teilnehmer AS t ON t.id_benutzer = p.id_benutzer AND t.id_partie = p.id 
                    JOIN karte as k ON k.id = p.id_karte
                    WHERE p.id = {start.game_id}
                    FOR UPDATE OF p;
                """
            )

            game = cursor.fetchone()

            if game is None:
                raise ValueError("Partie existiert nicht.")

            (
                status,
                host_player_id,
                map_id,
                host_name,
                map_name,
                width,
                height,
                current_round,
                max_players,
            ) = game

            if host_player_id != start.player_id:
                raise ValueError("Nur der Host kann die Partie starten.")

            if status != Status.InProgress.value or current_round != 0:
                raise ValueError(
                    "Partie ist bereits gestartet oder noch im Editor-Modus."
                )

            # 2 Check player roles
            cursor.execute(
                t"""
                    SELECT id, spielerrolle
                    FROM teilnehmer
                    WHERE id_partie = {start.game_id} AND teilnehmertyp = 'spieler' AND aktiv = TRUE
                    ORDER BY id
                    FOR UPDATE;
                    """
            )
            humans = cursor.fetchall()

            mister_x = [pid for pid, role in humans if role == "mister_x"]

            detectives = [pid for pid, role in humans if role == "detektiv"]

            if not 2 <= len(humans) <= 6:
                raise ValueError("Partie benötigt zwischen 2 und 6 Spieler")

            if len(mister_x) != 1 or len(detectives) != len(humans) - 1:
                raise ValueError("Genau ein Mister X und mindestens ein Detektiv.")

            # 3 Create Bobbys
            bobbies_needed = {
                2: 2,
                3: 2,
                4: 1,
            }
            bobby_count = bobbies_needed.get(len(humans), 0)

            cursor.execute(
                t"""
                    INSERT INTO teilnehmer (id_partie, teilnehmertyp, spielerrolle)
                    SELECT {start.game_id}, 'bobby', 'detektiv'
                    FROM generate_series(1, {bobby_count})
                    RETURNING id;
                """
            )
            bobby_ids = [row[0] for row in cursor.fetchall()]

            # 4 Set turn order (Mister X first)
            turn_order = mister_x + detectives + bobby_ids

            # 5 Select random starting nodes
            cursor.execute(
                t"""
                    SELECT k.id
                    FROM knoten AS k
                    WHERE k.id_karte = {map_id}
                    AND EXISTS (
                        SELECT 1 
                        FROM verbindung AS v
                        WHERE k.id IN (v.id_startknoten, v.id_zielknoten)
                    )
                    ORDER BY random();
                """
            )
            node_ids = [row[0] for row in cursor.fetchall()]

            if len(node_ids) < len(turn_order):
                raise ValueError("Nicht genug Startknoten auf der Karte.")

            cursor.executemany(
                """
                    UPDATE teilnehmer
                    SET id_startknoten = %s, id_aktueller_knoten = %s, reihenfolge = %s
                    WHERE id = %s;
                    """,
                [
                    (node, node, order, pid)
                    for order, (pid, node) in enumerate(
                        zip(turn_order, node_ids), start=1
                    )
                ],
            )

            # 6 Initialize ticket inventories
            cursor.execute("SELECT id, name FROM ticketart")
            ticket_ids = {name: tid for tid, name in cursor.fetchall()}

            required = {
                "Taxiticket",
                "Busticket",
                "Undergroundticket",
                "Blackticket",
                "Doppelzugticket",
            }

            if not required.issubset(ticket_ids):
                raise ValueError("Fehlende benötigte Tickettypen in Datenbank.")

            detective_tickets = {
                "Taxiticket": 14,
                "Busticket": 10,
                "Undergroundticket": 4,
                "Blackticket": 0,
                "Doppelzugticket": 0,
            }

            mister_x_tickets = {
                "Taxiticket": 57 - 11 * len(detectives),
                "Busticket": 45 - 8 * len(detectives),
                "Undergroundticket": 23 - 4 * len(detectives),
                "Blackticket": 5,
                "Doppelzugticket": 2,
            }

            ticket_rows = [
                (tid, ticket_ids[name], count)
                for tid, role in humans
                for name, count in (
                    mister_x_tickets if role == "mister_x" else detective_tickets
                ).items()
            ]

            cursor.executemany(
                """
                    INSERT INTO ticketbestand (id_teilnehmer, id_ticketart, anzahl)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (id_teilnehmer, id_ticketart)
                    DO UPDATE SET anzahl = EXCLUDED.anzahl;
                """,
                ticket_rows,
            )

            # 7 Start Game
            cursor.execute(
                t"""
                    UPDATE partie
                    SET status = 'laufend',
                        aktuelle_runde = 1,
                        aktuelle_phase = 'mister_x',
                        aktuelle_reihenfolge = 1
                    WHERE id = {start.game_id};
                """
            )

            # 8 Load map for initial GameState
            cursor.execute(
                t"""
                    SELECT id, nummer, position_x, position_y
                    FROM knoten
                    WHERE id_karte = {map_id};
                """
            )
            nodes = [
                MapNode(
                    node_id=nid,
                    number=num,
                    position_x=x,
                    position_y=y,
                )
                for nid, num, x, y in cursor.fetchall()
            ]

            connections = get_map_connections(cursor, map_id)

            cursor.execute(
                t"""
                    SELECT DISTINCT vm.id, vm.name
                    FROM verkehrsmittel AS vm
                    JOIN verbindung AS v ON v.id_verkehrsmittel = vm.id
                    JOIN knoten AS k ON k.id = v.id_startknoten
                    WHERE k.id_karte = {map_id};
                """
            )

            vehicles = [
                Vehicle(vehicle_id=vid, name=name) for vid, name in cursor.fetchall()
            ]

            # 9 Load tickets for GameState
            cursor.execute(
                t"""
                    SELECT t.id, ta.id, ta.name, ta.id_verkehrsmittel, tb.anzahl
                    FROM ticketbestand AS tb
                    JOIN ticketart AS ta ON ta.id = tb.id_ticketart
                    JOIN teilnehmer AS t ON t.id = tb.id_teilnehmer
                    WHERE t.id_partie = {start.game_id};
                """
            )
            tickets_by_player = {}

            for pid, tid, name, vehicle_id, count in cursor.fetchall():
                allowed = (
                    [v for v in vehicles if v.vehicle_id == vehicle_id]
                    if vehicle_id is not None
                    else vehicles
                )
                tickets_by_player.setdefault(pid, []).append(
                    Ticket(
                        ticket_type_id=tid,
                        name=name,
                        count=count,
                        allowed_vehicles=allowed,
                    )
                )

            # 10 Load players for GameState
            cursor.execute(
                t"""
                    SELECT t.id, b.benutzername, t.teilnehmertyp, t.spielerrolle, t.id_startknoten, t.id_aktueller_knoten, t.reihenfolge
                    FROM teilnehmer AS t
                    LEFT JOIN benutzer AS b ON b.id = t.id_benutzer
                    WHERE t.id_partie = {start.game_id}
                    ORDER BY t.reihenfolge NULLS LAST, t.id;
                """
            )
            bobby_names = iter([f"Bobby {i}" for i in range(1, bobby_count + 1)])
            players = [
                Player(
                    player_id=pid,
                    name=name or next(bobby_names),
                    player_type=player_type,
                    role=Role(role) if role else None,
                    tickets=tickets_by_player.get(pid, []),
                    starting_node=starting_node,
                    current_node=current_node,
                    turn_order=order,
                )
                for pid, name, player_type, role, starting_node, current_node, order in cursor.fetchall()
            ]

            mrx = next(p for p in players if p.role == Role.MisterX)

            # 11 Construct initial GameState
            self.gamestate = GameState(
                info=GameInfo(
                    room_id=start.game_id,
                    creator_name=host_name,
                    map_id=map_id,
                    map_name=map_name,
                    map_dimensions=[width, height],
                    status=Status.InProgress,
                    end_cause=None,
                    players=len(humans),
                    max_players=max_players,
                    current_round=1,
                    current_phase=Phase.MisterX,
                ),
                active_player=1,
                players=players,
                nodes=nodes,
                connections=connections,
                vehicles=vehicles,
                mister_x_revealed_positions={0: mrx.current_node},
            )

    # TODO: Only send full gamestate to mister-x. All other players only get the masked gamestate.
    # Issue: The host might not be mister-x, so we don't know the Socket.IO session ID of mister-x.
    async def fullfill(self, sio: FastAPISocketIO):
        await sio.emit("gamestate", self.gamestate, room=str(self.start.game_id))
        return {"game_id": self.start.game_id, "status": "laufend"}


class ChooseRoleQuery(Query):
    def __init__(self, conn: DBConnection, sid, choice: ChooseRole):
        self.choice = choice
        self.gamestate = None
        self.room_id = choice.game_id
        self.player_name = None
        self.role = None
        match choice.role:
            case Role.Detective:
                self.role = "Detektiv"
            case Role.MisterX:
                self.role = "Mister X"
            case _:
                self.role = "Zuschauer"

        with conn.transaction():
            cursor = conn.cursor()

            # 1 Check game status
            cursor.execute(
                t"""
                SELECT status, aktuelle_runde, max_spieler
                FROM partie
                WHERE id = {choice.game_id}
                FOR UPDATE;
                """
            )
            game = cursor.fetchone()

            if game is None:
                raise ValueError("Partie existiert nicht.")

            if game[0] != Status.InProgress.value or game[1] != 0:
                raise ValueError("Rollenauswahl nur vor Spielbeginn möglich")

            # 2 Check participant
            cursor.execute(
                t"""
                SELECT t.id, b.benutzername
                FROM teilnehmer AS t
                JOIN benutzer AS b on b.id = t.id_benutzer
                WHERE t.id_partie = {choice.game_id} AND t.id = {choice.player_id};
                """
            )
            player = cursor.fetchone()

            if player is None:
                raise ValueError("Spieler ist kein aktiver Teilnehmer")

            participant_id, self.player_name = player

            # 3 Check whether Mister X is already taken
            if choice.role == Role.MisterX:
                cursor.execute(
                    t"""
                    SELECT 1
                    FROM teilnehmer
                    WHERE id_partie = {choice.game_id} AND spielerrolle = 'mister_x' AND id != {participant_id}
                    """
                )

                if cursor.fetchone() is not None:
                    raise ValueError("Mister X ist bereits vergeben")

            # 3a Check whether the maximum number of players is reached
            if choice.role:
                cursor.execute(
                    t"""
                    SELECT COUNT(*)
                    FROM teilnehmer
                    WHERE id_partie = {choice.game_id} AND teilnehmertyp = 'spieler' AND id != {participant_id}
                    """
                )

                if cursor.fetchone()[0] >= game[2]:
                    raise ValueError("Maximale Spieleranzahl erreicht")

            # 4a Assign selected Role
            if choice.role:
                cursor.execute(
                    t"""
                    UPDATE teilnehmer
                    SET 
                        teilnehmertyp = 'spieler',
                        spielerrolle = {choice.role.value},
                        aktiv = TRUE
                    WHERE id = {participant_id}
                    """
                )

            # 4b Or revert to spectator
            else:
                cursor.execute(
                    t"""
                    UPDATE teilnehmer
                    SET 
                        teilnehmertyp = 'zuschauer',
                        spielerrolle = NULL,
                        aktiv = FALSE
                    WHERE id = {participant_id}
                    """
                )

            self.gamestate = get_gamestate(cursor, choice.game_id)
            assert self.gamestate is not None, (
                f"Kein Gamestate für Raum {choice.game_id} vorhanden"
            )

    async def fullfill(self, sio: FastAPISocketIO):
        room = str(self.room_id)
        await sio.emit(
            event="gamestate",
            room=room,
            data=self.gamestate,
        )
        message = f"Spieler {self.player_name} hat Rolle {self.role} ausgewählt"
        await sio.emit(
            "chat",
            data={
                "sender": "Server",
                "content": message,
            },
            room=room,
        )

        return True


class ExportMapQuery:
    def __init__(self, conn: DBConnection, sid, exportmap: ExportedMap):
        self.sid = sid
        self.map_id = None
        self.map_version = None
        self.error = None

        with conn.transaction():
            cursor = conn.cursor()
            assert len(exportmap.name) > 0, "Karte benötigt einen Namen"
            assert exportmap.dimensions[0] > 0, "Kartenbreite muss positiv sein"
            assert exportmap.dimensions[1] > 0, "Kartenhöhe muss positiv sein"
            assert len(exportmap.nodes) >= 10, "Karte benötigt mindestens 10 Knoten"
            assert len(exportmap.connections) >= 10, (
                "Karte benötigt mindestens 10 Verbindungen"
            )

            row = cursor.execute(
                t"""
                SELECT COALESCE(MAX(version), 1)
                FROM karte
                WHERE name = {exportmap.name};
                """
            ).fetchone()
            current_version = row[0] if row else None
            self.map_version = current_version + 1 if current_version else 1

            background_id = None
            if current_version:
                row = cursor.execute(
                    t"""
                    SELECT id_hintergrund
                    FROM karte
                    WHERE name = {exportmap.name} AND version = {current_version};
                    """
                ).fetchone()
                background_id = row[0] if row else None

            if exportmap.background:
                row = cursor.execute(
                    t"""
                    INSERT INTO hintergrund(data) 
                    VALUES ({exportmap.background})
                    RETURNING id;
                    """
                ).fetchone()
                background_id = row[0] if row else None

            row = cursor.execute(
                t"""
                INSERT INTO karte(name, version, breite, hoehe, id_hintergrund) 
                VALUES ({exportmap.name}, {self.map_version}, {exportmap.dimensions[0]}, {exportmap.dimensions[1]}, {background_id})
                RETURNING id;
                """
            ).fetchone()
            self.map_id = row[0]

            assert self.map_version is not None
            assert self.map_id is not None

            nodes = [
                (self.map_id, node.number, node.position_x, node.position_y)
                for node in exportmap.nodes
            ]
            orig_id_number_map = {node.node_id: node.number for node in exportmap.nodes}
            new_number_id_map = {node.number: None for node in exportmap.nodes}

            cursor.executemany(
                """
                INSERT INTO knoten(id_karte, nummer, position_x, position_y) 
                VALUES (%s, %s, %s, %s);
                """,
                nodes,
            )
            rows = cursor.execute(
                t"""
                SELECT id, nummer
                FROM knoten
                WHERE id_karte = {self.map_id};
                """
            ).fetchall()
            for node_id, number in rows:
                new_number_id_map[number] = node_id

            # Translate editor-IDs to database-IDs via node numbers
            for c in exportmap.connections:
                orig_from = c.from_node_id
                orig_to = c.from_node_id
                orig_via = [v for v in c.via]

                c.from_node_id = new_number_id_map.get(
                    orig_id_number_map.get(c.from_node_id, None), None
                )
                c.to_node_id = new_number_id_map.get(
                    orig_id_number_map.get(c.to_node_id, None), None
                )
                c.via = [
                    new_number_id_map.get(orig_id_number_map.get(v, None), None)
                    for v in c.via
                ]

                assert c.from_node_id is not None, (
                    f"Connection from node not translated: {orig_from}"
                )
                assert c.to_node_id is not None, (
                    f"Connection to node not translated: {orig_to}"
                )
                for i, v in enumerate(iter(orig_via)):
                    assert c.via[i] is not None, (
                        f"Connection to node not translated: {v}"
                    )

            connections = get_all_segements(exportmap.connections)
            rows = cursor.executemany(
                """
                INSERT INTO verbindung(id_startknoten, id_zielknoten, id_verkehrsmittel, halt_start, halt_ziel) 
                VALUES (%s, %s, %s, %s, %s);
                """,
                connections,
            )

    async def fullfill(self, sio: FastAPISocketIO):
        if self.error is not None:
            await sio.emit("error", to=self.sid, data=self.error)
            return None
        else:
            return {"id": self.map_id, "version": self.map_version}


class ImportMapQuery:
    def __init__(self, conn: DBConnection, sid, map_name: str):
        self.sid = sid
        self.map_id = None
        self.map = None

        with conn.transaction():
            cursor = conn.cursor()
            row = cursor.execute(
                t"""
                SELECT id, breite, hoehe
                FROM karte
                WHERE name = {map_name}
                ORDER BY version DESC;
                """
            ).fetchone()
            self.map_id = row[0] if row else None
            dimensions = (row[1], row[2]) if row else None
            assert self.map_id is not None, f"Keine ID für Karte {map_name} gefunden"

            nodes = get_map_nodes(cursor, self.map_id)
            connections = get_map_connections(cursor, self.map_id)
            vehicles = get_map_vehicles(cursor, self.map_id)
            background = get_background(cursor, self.map_id)

            self.map = ExportedMap(
                name=map_name,
                dimensions=dimensions,
                nodes=nodes,
                connections=connections,
                vehicles=vehicles,
                background=background,
            )

    async def fullfill(self, sio: FastAPISocketIO):
        await sio.emit("import_map", to=self.sid, data=self.map)


class FeedbackQuery(Query):
    submitted_players: set[tuple[int, int]] = set()

    def __init__(self, conn: DBConnection, sid, feedback: Feedback):
        # 1 Validate answers
        if set(feedback.standard_answers) != set(range(1, 31)):
            raise ValueError("Bitte beantworte alle 30 Fragen.")

        if any(not 0 <= value <= 5 for value in feedback.standard_answers.values()):
            raise ValueError("Antworten müssen zwischen 0 und 5 liegen.")

        free_text_answers = {}

        for number, answer in (feedback.free_text_answers or {}).items():
            if number not in (1, 2, 3):
                raise ValueError("Ungültige Freitextfrage.")

            if answer.strip():
                free_text_answers[number] = answer.strip()

        # 2 Check for duplicate feedback
        submission = (feedback.game_id, feedback.player_id)

        if submission in self.submitted_players:
            raise ValueError("Du hast bereits Feedback für diese Partie abgegeben.")

        with conn.transaction():
            cursor = conn.cursor()

            # 3 Get player role and winner
            cursor.execute(
                t"""
                    SELECT t.spielerrolle, p.gewinner
                    FROM teilnehmer AS t
                    JOIN partie AS p ON p.id = t.id_partie
                    WHERE t.id = {feedback.player_id}
                    AND p.id = {feedback.game_id}
                    AND p.status = 'beendet'
                    AND p.gewinner IS NOT NULL
                    AND t.teilnehmertyp = 'spieler'
                    AND t.reihenfolge IS NOT NULL;
                """
            )

            player = cursor.fetchone()

            if player is None:
                raise ValueError(
                    "Feedback kann für diese Partie nicht abgegeben werden."
                )

            role, winner = player

            # 4 Count human players
            cursor.execute(
                t"""
                    SELECT COUNT(*)
                    FROM teilnehmer
                    WHERE id_partie = {feedback.game_id}
                    AND teilnehmertyp = 'spieler'
                    AND reihenfolge IS NOT NULL;
                """
            )

            group_size = cursor.fetchone()[0]

            # 5 Save feedback
            cursor.execute(
                t"""
                    INSERT INTO feedback (
                        rolle,
                        gruppengroesse,
                        gewinner,
                        standard_antworten,
                        freitext_antworten
                    )
                    VALUES (
                        {role},
                        {group_size},
                        {winner},
                        {Jsonb(feedback.standard_answers)},
                        {Jsonb(free_text_answers) if free_text_answers else None}
                    );
                """
            )

        self.submitted_players.add(submission)

    async def fullfill(self, sio: FastAPISocketIO):
        return True
