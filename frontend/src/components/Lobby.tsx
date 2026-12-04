import { type GameInfo } from "../interfaces.ts";
import LobbyGame from "../components/LobbyGame.tsx";
import Chat from "./Chat.tsx";
import { addErrorPopup, addInfoPopup, addSuccessPopup, addWarningPopup, type PopupSetter } from "./PopupList.tsx";

type LobbyProps = {
    active: boolean,
    socket: any,
    playerName: string,
    rooms: GameInfo[],
    setPopupList: PopupSetter,
    handleRoomJoin: (room_id: number) => void;
    handleRoomCreate: () => void;
    handleRoomDelete: (room_id: number) => void;
    handleSwitchToEditor: () => void;
}

export default function Lobby({ active, socket, playerName, rooms, setPopupList, handleRoomJoin, handleRoomCreate, handleRoomDelete, handleSwitchToEditor }: LobbyProps) {
    if (!active) {
        return null
    }

    return <div className="Lobby">
        <div className="MainPanel">
            <h1>Aktuelle Spielräume</h1>
            <button onClick={() => addErrorPopup(setPopupList, "Fehlerbeschreibung in einem Popup", 2000)}>Fehler auslösen</button>
            <button onClick={() => addWarningPopup(setPopupList, "Warnung", 2000)}>Warnung auslösen</button>
            <button onClick={() => addSuccessPopup(setPopupList, "Success", 2000)}>Success auslösen</button>
            <button onClick={() => addInfoPopup(setPopupList, "Info", 2000)}>Info auslösen</button>
            <button onClick={() => handleRoomCreate()}> Raum erstellen</button>
            <button onClick={() => handleSwitchToEditor()}>Neue Karte anlegen</button>

            <ul className="LobbyGameList">
                {
                    rooms.map((info, index) =>
                        <LobbyGame key={index} info={info} playerName={playerName} onClick={() => handleRoomJoin(info.room_id)} onDelete={() => handleRoomDelete(info.room_id)} />)
                }
            </ul>
        </div>
        <div className="SidePanel">
            <div className="SidePanelTop"></div>
            <Chat active={active} socket={socket} playerName={playerName} />
        </div>
    </div>
}