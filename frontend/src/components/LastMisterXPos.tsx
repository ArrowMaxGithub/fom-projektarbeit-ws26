import type { MapNode } from "../interfaces"

export interface LastMisterXPosProps {
    node: MapNode | null,
    nodeSize: number,
    zoom: number,
}

export function LastMisterXPos({ node, nodeSize, zoom }: LastMisterXPosProps) {
    const scale = Math.max(1.0, zoom);
    const repeats = 12;
    const gap = 0.0;
    const dashLength = 1 - gap;
    const colors = ["white", "crimson"];
    const cx = node?.position_x ?? 0;
    const cy = node?.position_y ?? 0;
    const size = (nodeSize + 20) * scale;
    const strokeWidth = 4 * scale;
    const radius = (size - strokeWidth) / 2;
    const strokeLinecap = "square";
    const fill = "none";
    const strokeDasharray = `${dashLength} ${colors.length - dashLength}`;
    const pathLength = colors.length * repeats;

    return <svg x={cx - 0.5 * size} y={cy - 0.5 * size} width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {colors.map((color, i) => (
            <circle
                key={i}
                visibility={node === null ? "hidden" : ""}
                className={"LastMisterXPos"}
                cx={0.5 * size}
                cy={0.5 * size}
                r={radius}
                fill={fill}
                stroke={color}
                strokeLinecap={strokeLinecap}
                strokeWidth={strokeWidth}
                pathLength={pathLength}
                strokeDasharray={strokeDasharray}
                strokeDashoffset={-i}
            />
        ))}
    </svg>
}