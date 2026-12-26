import { useRef, useState } from "react";
import type { SubmitEvent } from "react";
import type { Socket } from "socket.io-client";
import type { Feedback as FeedbackData } from "../interfaces.ts";

const likert = [
    "Nicht beurteilbar",
    "Stimme gar nicht zu",
    "Stimme eher nicht zu",
    "Teils/teils",
    "Stimme eher zu",
    "Stimme vollständig zu",
]

const questions = [
    "Ich konnte jederzeit erkennen, in was für einer Spielphase ich mich befand.",
    "Es war für mich jederzeit ersichtlich, welcher Spieler am Zug war.",
    "Ich erhielt verständliche Rückmeldungen auf meine Aktionen.",

    "Die verwendeten Begriffe und Bezeichnungen waren für mich verständlich.",
    "Die verwendeten Symbole waren intuitiv verständlich.",
    "Die Darstellung der Spielkarte zeigte einen klaren Verlauf der Verbindungslinien.",

    "Ich konnte mich frei und selbständig innerhalb der Benutzeroberfläche bewegen.",
    "Ich konnte begonnene Aktionen vor ihrer endgültigen Ausführung abbrechen oder sie unkompliziert rückgängig machen.",
    "Ich konnte die Spiellobby bei Bedarf problemlos verlassen und wieder zurückkehren.",

    "Die Benutzeroberfläche war über alle Ansichten hinweg einheitlich gestaltet.",
    "Gleichartige Bedienelemente verhielten sich stets auf dieselbe Weise.",
    "Die Verwendung von Farben und Symbolen war konsistent.",

    "Die Benutzeroberfläche half mir dabei, ungültige Aktionen zu vermeiden.",
    "Die Benutzeroberfläche half mir dabei, unbeabsichtigte Aktionen zu vermeiden.",
    "Nicht verfügbare Aktionen waren eindeutig als solche erkennbar.",

    "Alle für meinen Spielzug notwendigen Informationen waren leicht zugänglich.",
    "Ich konnte verfügbare Handlungsmöglichkeiten erkennen, ohne mir diese merken zu müssen.",
    "Mithilfe der Zughistorie konnte ich vergangene Spielzüge von Mr. X einfach nachvollziehen.",

    "Ich konnte meine Spielzüge ohne unnötige Zwischenschritte durchführen.",
    "Häufig benötigte Spielfunktionen waren schnell erreichbar.",
    "Mit zunehmender Spielerfahrung konnte ich das Spiel effizienter bedienen.",

    "Die Benutzeroberfläche war übersichtlich gestaltet.",
    "Die Benutzeroberfläche enthielt keine unnötigen oder ablenkenden Elemente.",
    "Wichtige Spielinformationen waren visuell ausreichend hervorgehoben.",

    "Fehlermeldungen waren für mich verständlich formuliert.",
    "Die Fehlermeldungen halfen mir, die Ursache eines Fehlers zu erkennen.",
    "Nach einem aufgetretenen Fehler war für mich ersichtlich, wie ich weitermachen konnte.",

    "Die Spielregeln waren leicht auffindbar.",
    "Die Spielregeln waren verständlich formuliert.",
    "Die bereitgestellten Erklärungen zu den Spielmechaniken ermöglichte mir einen selbstständigen Einstieg in das Spiel."
];

const openQuestions = [
    "Welche Aspekte der Benutzeroberfläche sind dir als besonders gut oder als besonders schlecht aufgefallen?",
    "Bei welchen Funktionen oder Spielmechaniken hattest du Schwierigkeiten?",
    "Welche konkreten Verbesserungen würdest du dir für GeoCatcher wünschen?"
];

type FeedbackProps = {
    socket: Socket,
    playerId: number,
    gameId: number,
    onSubmitted: () => void,
    onError: (msg: string) => void,
}

export default function Feedback({ socket, playerId, gameId, onSubmitted, onError }: FeedbackProps) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [sending, setSending] = useState(false);

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        if (sending) {
            return;
        }

        const formData = new FormData(event.currentTarget);
        const standardAnswers: Record<number, number> = {};
        const freeTextAnswers: Record<number, string> = {};

        for (let i = 1; i <= questions.length; i++) {
            standardAnswers[i] = Number(formData.get(`frage_${i}`));
        }

        for (let i = 1; i <= openQuestions.length; i++) {
            freeTextAnswers[i] = String(formData.get(`freitext_${i}`) ?? "");
        }

        const feedback: FeedbackData = {
            player_id: playerId,
            game_id: gameId,
            standard_answers: standardAnswers,
            free_text_answers: freeTextAnswers
        };

        setSending(true);

        socket.timeout(10000).emit("feedback", feedback, (error: Error | null, success?: boolean) => {
            setSending(false);
            dialog.current?.close();

            if (error) {
                onError("Keine Bestätigung vom Server erhalten.");
            } else if (success === true) {
                onSubmitted();
            }
        });
    }

    return <>
        <button onClick={() => dialog.current?.showModal()}>
            Feedback geben
        </button>

        <dialog ref={dialog} className="Feedback">

            <h1>Feedback zu GeoCatcher</h1>

            <p>
                Hilf uns dabei, die Benutzerfreundlichkeit von GeoCatcher zu verbessern.
                Die Teilnahme ist freiwillig und dauert etwa 5 Minuten.
                Bewerte dazu die folgenden Aussagen anhand der Antwortskala.
            </p>

            <h2>Antwortskala</h2>

            <ul>
                <li>0 – Nicht beurteilbar</li>
                <li>1 – Stimme gar nicht zu</li>
                <li>2 – Stimme eher nicht zu</li>
                <li>3 – Teils/teils</li>
                <li>4 – Stimme eher zu</li>
                <li>5 – Stimme vollständig zu</li>
            </ul>

            <form onSubmit={handleSubmit}>

                <h2>Fragenkatalog</h2>

                {questions.map((question, q_index) =>
                    <fieldset key={q_index}>
                        <legend>{q_index + 1}. {question}</legend>

                        {[0, 1, 2, 3, 4, 5].map((value, v_index) =>
                            <label title={likert[v_index]} key={value}>
                                <input
                                    title={likert[v_index]}
                                    type="radio"
                                    name={`frage_${q_index + 1}`}
                                    value={value}
                                    required
                                />
                                {value}
                            </label>
                        )}
                    </fieldset>
                )}

                <h2>Ergänzende offene Fragen (freiwillig)</h2>

                <p>Bitte gib keine personenbezogenen Informationen an.</p>

                {openQuestions.map((question, q_index) =>
                    <div key={q_index}>
                        <label>
                            <p>{question}</p>
                            <textarea
                                name={`freitext_${q_index + 1}`}
                                rows={3}
                            />
                        </label>
                    </div>
                )}

                <button type="submit" disabled={sending}>
                    Feedback senden
                </button>

                <button type="button" onClick={() => dialog.current?.close()}>
                    Schließen
                </button>

            </form>

        </dialog>
    </>
}