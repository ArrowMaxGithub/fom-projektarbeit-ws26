import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Kind, type PopupMessageDate } from "./PopupMessage";
import PopupMessage from "./PopupMessage";

type PopupListProps = {
    popupList: PopupMessageDate[],
    setPopupList: PopupSetter,
}

export type PopupSetter = Dispatch<SetStateAction<PopupMessageDate[]>>;

export function successPopup(message: string, timeout: number): PopupMessageDate {
    return { message, kind: Kind.Success, timeout, remaining: timeout };
}

export function infoPopup(message: string, timeout: number): PopupMessageDate {
    return { message, kind: Kind.Info, timeout, remaining: timeout };
}

export function warningPopup(message: string, timeout: number): PopupMessageDate {
    return { message, kind: Kind.Warning, timeout, remaining: timeout };
}

export function errorPopup(message: string, timeout: number): PopupMessageDate {
    return { message, kind: Kind.Error, timeout, remaining: timeout };
}

export default function PopupList({ popupList, setPopupList }: PopupListProps) {
    const [stopDecay, setStopDecay] = useState<boolean>(false);
    const INTERVAL = 10;

    useEffect(() => {
        const interval = setInterval(decrementDecays, INTERVAL);
        return () => clearInterval(interval);
    }, [stopDecay]);

    function decrementDecays() {
        if (stopDecay) {
            setPopupList((prev) => prev.filter((pop) => pop.remaining > 0));
        } else {
            setPopupList((prev) => prev.map((pop, index) => {
                const rem = index < 5 ? pop.remaining - INTERVAL : pop.remaining;
                return { ...pop, remaining: rem };
            }).filter((pop) => pop.remaining > 0));
        }
    }

    return <div className="PopupList" onMouseEnter={() => setStopDecay(true)} onMouseLeave={() => setStopDecay(false)}>
        {
            popupList.slice(0, 5).map((pop, index) => <PopupMessage key={`PopupMessage${index}${pop.kind}`} message={pop.message} kind={pop.kind} timeout={pop.timeout} remaining={pop.remaining} onClick={() => pop.remaining = 0}></PopupMessage>)
        }
    </div>
}