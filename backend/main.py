import asyncio
import atexit
import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path

import psycopg
from fastapi import FastAPI
from models import *
from psycopg_pool import ConnectionPool
from pydantic_socketio import ASGIApp, AsyncServer
from queries import *


@asynccontextmanager
async def lifespan(app: FastAPI):
    cleanup_task = asyncio.create_task(cleanup_games())
    restart_task = asyncio.create_task(cleanup_and_restart())
    yield
    cleanup_task.cancel()
    restart_task.cancel()
    try:
        await cleanup_task
        await restart_task
    except asyncio.CancelledError:
        pass


api = FastAPI(
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

sio = AsyncServer(
    async_mode="asgi",
    max_http_buffer_size=8_000_000,
)

app = ASGIApp(sio, other_asgi_app=api)

user = os.getenv("POSTGRES_LOCAL_USER")
password = os.getenv("POSTGRES_LOCAL_PASSWORD")
dbname = os.getenv("POSTGRES_DB")
conninfo = f"host=database port=5432 dbname={dbname} user={user} password={password}"

pool = ConnectionPool(
    conninfo,
    open=True,  # Populate pool on startup
)


# TODO: Remove in prod
# def truncate_db_reseed():
#     print("Resetting database to initial seed state")
#     superpassword = os.getenv("POSTGRES_PASSWORD")
#     conninfo = f"host=database port=5432 dbname={dbname} user=postgres password={superpassword}"

#     with open("seed.sql", "r") as seed_file:
#         seed = seed_file.read()
#         with psycopg.connect(conninfo) as conn:
#             cursor = conn.cursor()
#             cursor.execute(
#                 t"""
#                     TRUNCATE verkehrsmittel, ticketart, benutzer, karte, partie, knoten, verbindung, teilnehmer, ticketbestand, ticketverbrauch, spielzug
#                     RESTART IDENTITY
#                     CASCADE;
#                 """
#             )
#             cursor.execute(seed)

#     print("Initialized seed state")


async def shutdown_server():
    print("Shutting down Socket.IO server")
    await sio.emit("error", "Server shutting down")  # Inform connected clients
    await sio.shutdown()
    print("Shutdown complete")


def exit():
    print("Server exiting")
    print("Closing PostgreSQL connection pool")
    pool.close()
    asyncio.run(shutdown_server())


atexit.register(exit)


# Error handling and propagation on a failed SQL-transaction
async def guarded_query(sid, QueryFn):
    try:
        query = QueryFn()

    except Exception as reason:  # noqa: BLE001
        print(f"Transaction aborted. Reason: {reason}")
        await sio.emit(
            event="error",
            data=f"{reason}",
            to=sid,  # Send error back to calling client
        )

    else:
        return await query.fullfill(sio)


# sid: Socket ID of the calling client
@sio.on("login")
async def login(sid, player_name: str):
    # Get a new connection from the connection pool
    with pool.connection() as conn:
        # Passing query constructor as lambda for error handling and transaction rollback.
        # This return statement will pass data back to the caller as ACK.
        return await guarded_query(sid, lambda: LoginQuery(conn, sid, player_name))


@sio.on("logout")
async def logout(sid, player_id: int):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: LogoutQuery(conn, sid, player_id))


@sio.on("room_join")
async def room_join(sid, player_id: int, room_id: int):
    with pool.connection() as conn:
        return await guarded_query(
            sid, lambda: RoomJoinQuery(conn, sid, player_id, room_id)
        )


@sio.on("room_leave")
async def room_leave(sid, player_id: int, room_id: int):
    with pool.connection() as conn:
        return await guarded_query(
            sid, lambda: RoomLeaveQuery(conn, sid, player_id, room_id)
        )


@sio.on("room_create")
async def room_create(sid, player_id: int):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: RoomCreateQuery(conn, sid, player_id))


@sio.on("room_delete")
async def room_delete(sid, player_id: int, room_id: int):
    with pool.connection() as conn:
        return await guarded_query(
            sid, lambda: RoomDeleteQuery(conn, sid, player_id, room_id)
        )


@sio.on("room_settings")
async def room_settings(sid, settings: RoomSettings):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: RoomSettingsQuery(conn, sid, settings))


@sio.on("switch_to_game")
async def switch_to_game(sid, start: StartGame):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: SwitchToGameQuery(conn, sid, start))


@sio.on("list_maps")
async def list_maps(sid):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: ListMapsQuery(conn, sid))


@sio.on("move")
async def move(sid, move: Move):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: MoveQuery(conn, sid, move))


@sio.on("start_game")
async def start_game(sid, start: StartGame):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: StartGameQuery(conn, sid, start))


@sio.on("choose_role")
async def choose_role(sid, choice: ChooseRole):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: ChooseRoleQuery(conn, sid, choice))


@sio.on("chat")
async def chat(sid, message: ChatMessage):
    return await guarded_query(sid, lambda: ChatQuery(sid, message))


@sio.on("export_map")
async def export_map(sid, exported_map: ExportedMap):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: ExportMapQuery(conn, sid, exported_map))


@sio.on("import_map")
async def import_map(sid, map_id: int):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: ImportMapQuery(conn, sid, map_id))


@sio.on("feedback")
async def feedback(sid, feedback: Feedback):
    with pool.connection() as conn:
        return await guarded_query(sid, lambda: FeedbackQuery(conn, sid, feedback))


# TODO: Remove in prod
# @sio.on("reset_database")
# async def reset_database(sid):
#     truncate_db_reseed()


# Server-to-client event
sio.register_emit("lobby", list[GameInfo], namespace="/")
sio.register_emit("gamestate", GameState, namespace="/")
sio.register_emit("import_map", ExportedMap, namespace="/")
sio.register_emit("load_background", bytes | None, namespace="/")
sio.register_emit("error", str, namespace="/")

# Auto-generate asyncapi.json on server start from pydantic-models.
# Needs to be called at the end of the file after all Socket.IO events.
# During development, the Vite dev server auto-generates TypeScript-interfaces from this file.
# Backend: models.py changes -> generate asyncapi.json -> Frontend: generate interfaces.ts
print("Generating asyncapi.json")
async_api = sio.asyncapi(title="API", version="1")
Path("asyncapi.json").write_text(
    json.dumps(async_api, indent=2) + "\n", encoding="utf-8"
)


async def cleanup_and_restart():
    while True:
        now = datetime.now()
        cutoff = (now + timedelta(days=1)).replace(
            hour=3, minute=55, second=0, microsecond=0
        )
        print(f"Cleanup and restart scheduled for {cutoff}")
        seconds = (cutoff - now).total_seconds()
        await asyncio.sleep(seconds)

        print("Cleanup and restart: notifying users")
        for i in range(5, 0, -1):
            await sio.emit(
                event="chat",
                data={
                    "sender": "Server",
                    "content": f"Serverneustart in {i} Minuten",
                },
            )
            await asyncio.sleep(60)

        await sio.emit(
            event="chat",
            data={
                "sender": "Server",
                "content": "Server startet neu",
            },
        )

        print("Cleanup and restart")

        try:
            connected_sids = list(sio.manager.get_participants("/", None))
            for sid in connected_sids:
                client_sid = sid[0] if isinstance(sid, tuple) else sid
                await sio.disconnect(client_sid)

            cleanup_truncate()
            with pool.connection() as conn, conn.transaction():
                cursor = conn.cursor()
                game_infos = get_game_infos(cursor)
                await sio.emit("lobby", game_infos, room="lobby")
        except BaseException as e:  # noqa: BLE001
            print(e)
        print("Cleanup and restart done")


async def cleanup_games():
    while True:
        await asyncio.sleep(900)
        print("Cleanup games")
        with pool.connection() as conn, conn.transaction():
            cursor = conn.cursor()
            cleanup_ended_games(cursor)
            game_infos = get_game_infos(cursor)
            await sio.emit("lobby", game_infos, room="lobby")
        print("Cleanup games done")
