import type { GameInfo } from "../interfaces";

type LobbyGameProps = {
    info: GameInfo,
    playerName: string,
    onClick: () => void;
    onDelete: () => void;
}

export default function LobbyGame({ info, playerName, onClick, onDelete }: LobbyGameProps) {
    let map_label = `Karte: ${info.map_name}`;

    let player_label = "";
    if (info.status === "laufend" || info.status === "lobby") {
        player_label = `Spieler: ${info.players} von ${info.max_players}`;
    };

    let status_label;
    switch (info.status) {
        case "lobby":
            status_label = "In Bearbeitung";
            break;
        case "laufend":
            status_label = "Laufende Partie";
            break;
        case "beendet":
            status_label = "Beendet";
            break;
        case "abgebrochen":
            status_label = "Beendet";
            break;
    }

    return <div className="LobbyGame">
        <div className="RoomName">
            <div>
                <h1>Raum {info.room_id}</h1>
                <h2>Ersteller: {info.creator_name}</h2>
                <h3>{map_label}</h3>
            </div>
            <button disabled ={info.status === "beendet" || info.status === "abgebrochen"} onClick={onClick}>Beitreten</button>
        </div>
        <div className="RoomStatus">
            <h1>{status_label}</h1>
            <h2>{player_label}</h2>
            <button disabled={info.creator_name !== playerName} onClick={() => confirm("Möchten Sie diesen Raum wirklich löschen?") && onDelete()}>Löschen</button>
        </div>
    </div>
}