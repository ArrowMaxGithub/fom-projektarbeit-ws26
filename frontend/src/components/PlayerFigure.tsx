import { useState } from "react";
import Figurine from "../assets/figurine.svg?react"
import SmallFigurine from "../assets/small_figurine.svg?react"

export interface PlayerFigureProps {
    color: string,
    textColor: string,
    x: number,
    y: number,
    scale: number,
    isPlayer: boolean
    playerName: string,
}
export function PlayerFigure({ color, textColor, x, y, scale, isPlayer, playerName }: PlayerFigureProps) {
    const [isHover, setIsHover] = useState(false);
    const height = Math.min(200, 60 * scale);
    const width = Math.min(100, 40 * scale);

    return <g>
        {isPlayer ?
            <Figurine
                className="PlayerFigurine"
                width={width}
                height={height}
                strokeWidth={2}
                stroke="#000000"
                fill={color}
                transform={`translate(${x} ${y})`}
            >
            </Figurine>
            :
            <SmallFigurine
                className="PlayerFigurine"
                width={width} height={height}
                strokeWidth={2} stroke="#000000"
                fill={color}
                transform={`translate(${x} ${y})`}
            ></SmallFigurine>
        }
        <text fill={textColor} x={x} y={y}>{isHover ? playerName : ""}</text>
        <rect
            width={width}
            height={height}
            x={x}
            y={y}
            stroke="transparent"
            fill="transparent"
            onPointerEnter={() => setIsHover(true)}
            onPointerLeave={() => setIsHover(false)}>
        </rect>
    </g>
}