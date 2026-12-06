import type { Connection, MapNode, Vehicle } from '../interfaces.ts';
import Accept from "../assets/tools/accept.svg?react"
import Delete from "../assets/tools/delete.svg?react"

type ConnContextMenuProps = {
    node: MapNode | null,
    nodeSize: number,
    onAccept: () => void,
    onDelete: () => void,
}

export default function ConnContextMenu({ node, nodeSize, onAccept, onDelete }: ConnContextMenuProps) {
    if (!node) {
        return null;
    }

    const x = node.position_x;
    const y = node.position_y;

    return <>
        <Accept className="Clickable" onClick={onAccept} x={x + nodeSize - 20} y={y - nodeSize + 20} width={40} height={40}></Accept>
        <Delete className="Clickable" onClick={onDelete} x={x + nodeSize - 20} y={y - nodeSize + 60} width={40} height={40}></Delete>
    </>
}