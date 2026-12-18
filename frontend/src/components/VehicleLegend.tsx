export interface VehicleLegendProps {
    name: string,
    color: string,
    rect_x: number,
    rect_y: number,
    text_x: number,
    text_y: number,
    textColor: string,
}

export function VehicleLegend({ name, color, rect_x, rect_y, text_x, text_y, textColor }: VehicleLegendProps) {
    return <g>
        <rect
            className="DefaultCursor"
            fill={color}
            stroke={color}
            x={rect_x}
            y={rect_y}
            width={20}
            height={20}>
        </rect>
        <text
            className="DefaultCursor VehicleLegend"
            fill={textColor}
            strokeWidth={0}
            x={text_x}
            y={text_y}
        >{`- ${name}`}</text>
    </g>
}