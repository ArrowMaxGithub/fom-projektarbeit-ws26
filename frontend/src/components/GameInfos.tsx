import { getPlayerColor } from "./PlayerColors.tsx";

type GameInfosProps = {
    gameover: boolean,
    turn_order: string[],
    round: number,
    active_player: string
    mister_x_show: number[],
    findPlayer: (name: string) => void,
}

export default function GameInfos({ gameover, turn_order, round, active_player, mister_x_show, findPlayer }: GameInfosProps) {
    if (gameover) {
        return null;
    }

    return <div className="GameInfos">
        <p>Runde: {round} von 22</p>
        <p>Zugreihenfolge: {turn_order.map((name, index) => <span key={index}> {index > 0 ? "->" : ""} <span className="Clickable" style={{ color: getPlayerColor(name) }} onClick={() => findPlayer(name)}>{name}</span> </span>)}</p>
        <p>Aktuell am Zug: {active_player === "-" ? "-" : <span className="Clickable" style={{ color: getPlayerColor(active_player) }} onClick={() => findPlayer(active_player)}>{active_player}</span>}</p>
        <p>Mister X wird wieder aufgedeckt in Runde: {mister_x_show.find(elem => elem > round) ?? "Keine"}</p>
    </div>
}
