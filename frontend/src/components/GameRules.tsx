import { useRef } from "react";

export default function GameRules() {
    const dialog = useRef<HTMLDialogElement>(null);

    return <>
        <button onClick={() => dialog.current?.showModal()}> Spielregeln</button>

        <dialog ref={dialog} className="GameRules">

            <h1>Spielregeln</h1>

            <h2>Spielziel</h2>
            <p>
                GeoCatcher ist ein Verfolgungsspiel für 2 bis 6 Spieler.
                Mister X versucht, seinen Verfolgern zu entkommen.
                Die Detektive müssen ihn innerhalb von 22 Runden fangen.
            </p>

            <h2>Spielablauf</h2>
            <p>
                Mister X beginnt jede Runde. Anschließend ziehen die Detektive und Bobbys (Hilfsdetektive) entsprechend ihrer Zugreihenfolge.
                Jeder Spieler bewegt sich entlang einer gültigen Verbindung zum nächsten Knotenpunkt.
            </p>

            <h2>Tickets und Verkehrsmittel</h2>
            <ul>
                <li>Taxi – Gelb</li>
                <li>Bus – Grün</li>
                <li>U-Bahn – Rot</li>
                <li>Blackticket – Schwarz</li>
                <li>Doppelzugticket – Orange</li>
            </ul>

            <p>
                Für eine Bewegung wird ein entsprechendes Ticket benötigt.
                Bobbys unterstützen die Detektive und benötigen keine Tickets, sie werden durch die Detektive bewegt.
            </p>

            <h2>Spezialtickets</h2>
            <p>
                Mit einem Blackticket kann Mister X das verwendete Verkehrsmittel geheim halten und jedes beliebige Verkehrsmittel nutzen.
                Außerdem hat er damit Zugang zu Routen, die den Detektiven verwehrt bleiben.
            </p>
            <p>
                Ein Doppelzugticket ermöglicht Mister X, in einer Runde zwei aufeinanderfolgende Bewegungen durchzuführen.
            </p>

            <h2>Mister X</h2>
            <p>
                Die Position von Mister X bleibt verborgen.
                Zu Beginn der Runden 4, 9, 14 und 19 wird seine Position aufgedeckt.
                Ein gestrichelter Kreis markiert seine zuletzt bekannte Position.
            </p>

            <h2>Spielende</h2>
            <p>
                Die Detektive gewinnen, wenn sie Mister X fangen oder er keine gültige Bewegung mehr durchführen kann.
                Mister X gewinnt, wenn er bis zum Spielende entkommt oder seine Verfolger bewegungsunfähig werden.
            </p>

            <button onClick={() => dialog.current?.close()}> Schließen</button>
        </dialog>
    </>
}