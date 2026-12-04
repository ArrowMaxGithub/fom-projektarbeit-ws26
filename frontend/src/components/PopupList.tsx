import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Kind, type PopupMessageDate } from "./PopupMessage";
import PopupMessage from "./PopupMessage";

type PopupListProps = {
    popupList: PopupMessageDate[],
    setPopupList: PopupSetter,
}

export type PopupSetter = Dispatch<SetStateAction<PopupMessageDate[]>>;

export function addInfoPopup(setter: PopupSetter, message: string, timeout: number) {
    setter((prev) => {
        const pop: PopupMessageDate = { message, kind: Kind.Info, timeout, remaining: timeout };
        return [...prev, pop];
    })
}

export function addSuccessPopup(setter: PopupSetter, message: string, timeout: number) {
    setter((prev) => {
        const pop: PopupMessageDate = { message, kind: Kind.Success, timeout, remaining: timeout };
        return [...prev, pop];
    })
}

export function addWarningPopup(setter: PopupSetter, message: string, timeout: number) {
    setter((prev) => {
        const pop: PopupMessageDate = { message, kind: Kind.Warning, timeout, remaining: timeout };
        return [...prev, pop];
    })
}

export function addErrorPopup(setter: PopupSetter, message: string, timeout: number) {
    setter((prev) => {
        const pop: PopupMessageDate = { message, kind: Kind.Error, timeout, remaining: timeout };
        return [...prev, pop];
    })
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