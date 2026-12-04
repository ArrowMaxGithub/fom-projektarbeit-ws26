import GameRules from "./GameRules.tsx";
import Logo from "../assets/icon_search.svg?react";

type LandingPageProps = {
    active: boolean,
    playerName: string;
    handleNameChange: (name: string) => void;
    handleLogin: () => void;
}

export default function LandingPage({ active, playerName, handleNameChange, handleLogin }: LandingPageProps) {
    if (!active) {
        return null;
    }

    return <div className="LandingPage">

        <header className="AccountBar">
            <div className="AccountBarLogo">
                <Logo />
                <span>GeoCatcher</span>
            </div>

            <GameRules />
        </header>

        <div className="LandingHero">

            <div className="LandingDescription">

                <h1>Willkommen bei<br />GeoCatcher.</h1>

                <h3>Eine Vorfolgungsjagd in deiner Stadt!</h3>

                <p>
                    Erstelle deine eigene Karte oder wähle eine unter den bereits erstellten Karten.
                    Schlüpfe in die Rolle eines Detektivs oder entkomme als Mister X deinen Verfolgern.
                    Plane deine Spielzüge und trickse deine Gegner aus.
                </p>
            </div>

            <div className="LandingPlay">

                <div className="LandingPreview">
                    <span>Gameplay-Vorschau</span>
                </div>

                <h2>Bereit für die Jagd?</h2>

                <form onSubmit={(event) => {
                    event.preventDefault();
                    handleLogin();
                }}>
                    <input
                        value={playerName}
                        onChange={(event) =>
                            handleNameChange(event.target.value)
                        }
                        placeholder="Benutzername"
                    />
                    <button type="submit">Jetzt spielen</button>
                </form>
            </div>
        </div>
    </div>
}