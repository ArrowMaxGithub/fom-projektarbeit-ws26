import { useRef } from "react";

export default function PrivacyPolicy() {
    const dialog = useRef<HTMLDialogElement>(null);

    return <>
        <button onClick={() => dialog.current?.showModal()}>
            Datenschutzhinweise
        </button>

        <dialog ref={dialog} className="PrivacyPolicy">

            <h1>Datenschutzhinweise</h1>

            <h2>1. Allgemeines</h2>
            <p>
                GeoCatcher ist ein nicht kommerzielles Softwareprojekt, das im Rahmen einer studentischen Projektarbeit entwickelt und betrieben wird.
            </p>

            <p>
                Für die Nutzung der Anwendung ist die Angabe persönlicher Informationen wie Klarname, Anschrift oder E-Mail-Adresse nicht erforderlich.
            </p>

            <h2>2. Verantwortliche Stelle</h2>
            <p>
                Verantwortlich für die Datenverarbeitung gemäß der Datenschutz-Grundverordnung (DSGVO):
            </p>

            <p>
                [Name und Kontaktdaten des Verantwortlichen] - Eine Email-Adresse sollte ausreichend sein
            </p>


            <h2>3. Verarbeitung von Verbindungsdaten</h2>
            <p>
                Beim Zugriff auf GeoCatcher wird deine IP-Adresse aus technischen Gründen verarbeitet und in Server-Logs gespeichert.
                Die Verarbeitung dient der Bereitstellung der Anwendung, dem Verbindungsaufbau sowie der Sicherstellung eines stabilen und sicheren Serverbetriebs.
                Rechtsgrundlage ist das berechtigte Interesse gemäß Art. 6 Abs. 1 lit. f DSGVO.
                Die Server-Logs werden nach [Speicherfrist] - wann? gelöscht.
            </p>

            <h2>4. Spielbezogene Daten</h2>
            <p>
                Zur Bereitstellung der Spielfunktionen werden selbst gewählte Benutzernamen und spielbezogene Informationen verarbeitet.
                Benutzernamen und Chatnachrichten können für andere Spielteilnehmer sichtbar sein.
                Bitte verwende keine personenbezogenen Informationen in deinem Benutzernamen oder in Chatnachrichten.
                Spielbezogene Daten werden nach [Speicherfrist oder Löschkriterien] - wann? gelöscht.
            </p>

            <p>
                Nach Beenden einer Partie hast du die Möglichkeit, freiwillig Feedback über dein Erlebnis mit der Website abzugeben.
                Rückschlüsse zu einem bestimmten Spieler sind dadurch ausgeschlossen.
                Dabei werden folgende Daten dauerhaft zum Zwecke der Analyse und Verbesserung der Website in einer Datenbank gespeichert:
            </p>

            <ul>
                <li> Spielerrolle bei Ende der Partie</li>
                <li>Größe der Spielergruppe</li>
                <li>Grund des Spielendes</li>
                <li>Gewählte Antworten des Fragekatalogs</li>
            </ul>

            <h2>5. Cookies und Tracking</h2>
            <p>
                GeoCatcher verwendet keine Cookies und Trackingtechnologien.
            </p>

            <h2>6. Hosting und Weitergabe von Daten</h2>
            <p>
                Die Anwendung wird eigenständig gehostet und betrieben.
                Eine Weitergabe personenbezogener Daten an Dritte erfolgt nicht, sofern keine gesetzliche Verpflichtung dazu besteht.
            </p>

            <h2>7. Betroffenenrechte</h2>
            <p>
                Gemäß der DSGVO hast du unter den jeweiligen gesetzlichen Voraussetzungen folgende Rechte:
                Gemäß der DSGVO hast du unter den jeweiligen gesetzlichen Voraussetzungen folgende Rechte:
            </p>

            <ul>
                <li>Recht auf Auskunft (Art. 15 DSGVO)</li>
                <li>Recht auf Berichtigung (Art. 16 DSGVO)</li>
                <li>Recht auf Löschung (Art. 17 DSGVO)</li>
                <li>Recht auf Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
                <li>Recht auf Beschwerde bei einer Datenschutzaufsichtsbehörde (Art. 77 DSGVO)</li>
            </ul>

            <p>
                Widerspruchsrecht: Du hast gemäß Art. 21 DSGVO das Recht, aus Gründen, die sich aus deiner besonderen Situation ergeben, der Verarbeitung deiner personenbezogenen Daten auf Grundlage berechtigter Interessen zu widersprechen.
                Zur Ausübung deiner Rechte kannst du dich an die oben genannte verantwortliche Stelle wenden.
            </p>

            <button onClick={() => dialog.current?.close()}>
                Schließen
            </button>

        </dialog>
    </>
}
