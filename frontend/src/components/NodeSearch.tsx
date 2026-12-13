import { useEffect, useState, type Dispatch, type SetStateAction } from "react"

export interface NodeSearchProps {
    nodeSearchOpen: boolean,
    setNodeSearchOpen: Dispatch<SetStateAction<boolean>>,
    onChange: (num: string) => void,
}

export function NodeSearch({ nodeSearchOpen, setNodeSearchOpen, onChange }: NodeSearchProps) {
    const [searchText, setSearchText] = useState<string>("");

    useEffect(() => {
        onChange(searchText);
    }, [searchText])

    useEffect(() => {
        if (!nodeSearchOpen) {
            setSearchText("");
        }
    }, [nodeSearchOpen]);

    return <div className="NodeSearch">
        {nodeSearchOpen && <input
            type="text"
            placeholder="Knoten oder Spieler suchen..."
            value={searchText}
            onChange={(e) => {
                setSearchText(e.target.value);
            }}
        />}
        <button onClick={() => {
            setNodeSearchOpen((prev) => !prev);
        }}>{nodeSearchOpen ? "x" : "🔍"}</button>
    </div>
}