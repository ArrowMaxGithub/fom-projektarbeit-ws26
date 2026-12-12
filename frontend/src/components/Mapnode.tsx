import type { FC, SVGProps, MouseEvent } from 'react'

type SvgComponent = FC<SVGProps<SVGSVGElement>>

import NodeAll from "../assets/nodes/node_all.svg?react"
import NodeBusBlack from "../assets/nodes/node_bus_black.svg?react"
import NodeBusSubway from "../assets/nodes/node_bus_subway.svg?react"
import NodeBusSubwayBlack from "../assets/nodes/node_bus_subway_black.svg?react"
import NodeBus from "../assets/nodes/node_bus.svg?react"
import NodeSubwayBlack from "../assets/nodes/node_subway_black.svg?react"
import NodeSubway from "../assets/nodes/node_subway.svg?react"
import NodeTaxiBusBlack from "../assets/nodes/node_taxi_bus_black.svg?react"
import NodeTaxiBusSubway from "../assets/nodes/node_taxi_bus_subway.svg?react"
import NodeTaxiBus from "../assets/nodes/node_taxi_bus.svg?react"
import NodeTaxiSubway from "../assets/nodes/node_taxi_subway.svg?react"
import NodeTaxiSubwayBlack from "../assets/nodes/node_taxi_subway_black.svg?react"
import NodeTaxi from "../assets/nodes/node_taxi.svg?react"
import NodeTaxiBlack from "../assets/nodes/node_taxi_black.svg?react"
import Node from "../assets/nodes/node.svg?react"
import SimpleNode from "../assets/nodes/simple_node.svg?react"

type MapnodeProps = {
    id: number,
    number: number,
    vehicles: number[],
    is_legal: boolean,
    is_selected: boolean,
    x: number,
    y: number,
    size: number,
    scale: number,
    onClick: (node_id: number) => void,
}

export default function Mapnode({ id, number, vehicles, is_legal, is_selected, x, y, size, scale, onClick }: MapnodeProps) {
    const vehiclesToNodeSvg: Record<string, SvgComponent> = {
        "1,2,3,4": NodeAll,
        "2,4": NodeBusBlack,
        "2,3": NodeBusSubway,
        "2,3,4": NodeBusSubwayBlack,
        "2": NodeBus,
        "3,4": NodeSubwayBlack,
        "3": NodeSubway,
        "1,2,4": NodeTaxiBusBlack,
        "1,2,3": NodeTaxiBusSubway,
        "1,2": NodeTaxiBus,
        "1,3": NodeTaxiSubway,
        "1,3,4": NodeTaxiSubwayBlack,
        "1,4": NodeTaxiBlack,
        "1": NodeTaxi,
    }

    const key = vehicles.join(",");
    let Icon = vehiclesToNodeSvg[key] ?? Node;
    let fontSize = 25;

    let className = "MapNodeText ";
    if (is_legal) {
        className += "Clickable ";
    } else {
        className += "Unclickable ";
    }

    if (scale > 1.0) {
        size *= scale;
        fontSize *= scale;
    }

    if (scale >= 1.5) {
        Icon = SimpleNode;
        fontSize = 35 * scale;
    }

    return <g>
        <Icon
            className={className}
            width={size}
            height={size}
            x={x - size * 0.5}
            y={y - size * 0.5}
        ></Icon>

        <text
            className={className}
            fill={"#000000"}
            stroke={"#000000"}
            x={x}
            y={y}
            fontSize={fontSize}
        >{number}</text>

        <circle
            className={is_selected ? className + "Selected " : className}
            r={size * 0.5 + 10}
            cx={x}
            cy={y}
            stroke={is_selected ? "#006500" : "none"}
            strokeWidth={4}
            fill={"transparent"}
            onClick={is_legal ? () => onClick(id) : () => undefined}
        >
        </circle>
    </g>
}