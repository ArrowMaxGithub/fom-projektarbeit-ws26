import Info from "../assets/info.svg?react"
import Success from "../assets/success.svg?react"
import Warning from "../assets/warning.svg?react"
import Error from "../assets/error.svg?react"
import type { Dispatch, SetStateAction } from "react"

export enum Kind {
    Info,
    Success,
    Warning,
    Error,
}

export type PopupMessageDate = {
    message: string,
    kind: Kind,
    timeout: number,
    remaining: number,
};

export type PopupMessageProps = {
    message: string,
    kind: Kind,
    timeout: number,
    remaining: number,
    onClick: () => void,
}

export default function PopupMessage({ message, kind, timeout, remaining, onClick }: PopupMessageProps) {
    let Icon;
    switch (kind) {
        case Kind.Info: Icon = Info; break;
        case Kind.Success: Icon = Success; break;
        case Kind.Warning: Icon = Warning; break;
        case Kind.Error: Icon = Error; break;
    }

    return <div className="Popup Clickable" onClick={onClick}>
        <Icon></Icon>
        <p>{message}</p>
        <div className="PopupDecay" style={{ width: `${remaining / timeout * 100}%` }}></div>
    </ div>
}