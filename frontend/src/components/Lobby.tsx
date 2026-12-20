import { type GameInfo } from "../interfaces.ts";
import LobbyGame from "../components/LobbyGame.tsx";
import Chat from "./Chat.tsx";

type LobbyProps = {
    active: boolean,
    socket: any,
    playerName: string,
    rooms: GameInfo[],
    handleRoomJoin: (room_id: number) => void;
    handleRoomCreate: () => void;
    handleRoomDelete: (room_id: number) => void;
    handleSwitchToEditor: () => void;
    onSuccess: (msg: string) => void,
    onInfo: (msg: string) => void,
    onWarn: (msg: string) => void,
    onError: (msg: string) => void,
}

export default function Lobby({ active, socket, playerName, rooms, handleRoomJoin, handleRoomCreate, handleRoomDelete, handleSwitchToEditor, onSuccess, onInfo, onWarn, onError }: LobbyProps) {
    if (!active) {
        return null
    }

    return <div className="Lobby">
        <div className="MainPanel">
            <h1>Aktuelle Spielräume</h1>
            <p hidden={rooms.length > 0}>Derzeit keine offenen Spielräume</p>
            <ul className="LobbyGameList">
                {
                    rooms.map((info, index) =>
                        <LobbyGame key={index} info={info} playerName={playerName} onClick={() => handleRoomJoin(info.room_id)} onDelete={() => handleRoomDelete(info.room_id)} />)
                }
            </ul>
        </div>
        <div className="SidePanel">
            <div className="SidePanelTop">
                <button onClick={() => handleRoomCreate()}>Neuen Raum anlegen</button>
                <button onClick={() => handleSwitchToEditor()}>Neue Karte anlegen</button>
            </div>
            <Chat active={active} socket={socket} playerName={playerName} />
        </div>
    </div >
}