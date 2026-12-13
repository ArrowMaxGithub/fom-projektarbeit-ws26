import Figurine from "../assets/figurine.svg?react"
import SmallFigurine from "../assets/small_figurine.svg?react"

export interface PlayerFigureProps {
    color: string,
    x: number,
    y: number,
    scale: number,
    isPlayer: boolean
}
export function PlayerFigure({ color, x, y, scale, isPlayer }: PlayerFigureProps) {
    const height = Math.min(200, 60 * scale);
    const width = Math.min(100, 40 * scale);

    if (isPlayer) {
        return <Figurine className="PlayerFigurine" width={width} height={height} strokeWidth={2} stroke="#000000" fill={color} transform={`translate(${x} ${y})`}></Figurine>
    } else {
        return <SmallFigurine className="PlayerFigurine" width={width} height={height} strokeWidth={2} stroke="#000000" fill={color} transform={`translate(${x} ${y})`}></SmallFigurine>
    }
}