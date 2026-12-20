import GameRules from "./GameRules.tsx";
import Logo from "../assets/icon_search.svg?react";
import PrivacyPolicy from "./PrivacyPolicy.tsx";

type LandingPageProps = {
    active: boolean,
    playerName: string;
    randomName: string;
    handleNameChange: (name: string) => void;
    handleLogin: () => void;
}

export default function LandingPage({ active, playerName, randomName, handleNameChange, handleLogin }: LandingPageProps) {
    if (!active) {
        return null;
    }

    return <div className="LandingPage">

        <div className="LandingIntro">

            <header className="AccountBar">
                <div className="AccountBarLogo">
                    <Logo />
                    <span>GeoCatcher</span>
                </div>

                <div className="AccountBarButtons">
                    <GameRules />
                    <PrivacyPolicy />
                </div>
            </header>

            <div className="LandingHero">

                <div className="LandingDescription">

                    <h1>Willkommen bei<br />GeoCatcher.</h1>

                    <h3>Eine Verfolgungsjagd in deiner Stadt!</h3>

                    <p>
                        Erstelle deine eigene Karte oder wähle eine unter den bereits erstellten Karten.
                        Schlüpfe in die Rolle eines Detektivs oder entkomme als Mister X deinen Verfolgern.
                        Plane deine Spielzüge und trickse deine Gegner aus.
                    </p>
                    <p>
                        Derzeit befindet sich Geo-Catcher noch in der offenen Betaphase. Hilf uns mit deinem Feedback nach Ende eines Spiels dabei, GeoCatcher weiter zu verbessern!
                    </p>
                </div>

                <div className="LandingPlay">

                    <div className="LandingPreview">
                        <video
                            src="/features/hero-v1.mp4"
                            autoPlay
                            loop
                            muted
                            playsInline
                            controls
                        />
                    </div>

                    <h2>Bereit für die Jagd?</h2>

                    <form onSubmit={(event) => {
                        event.preventDefault();
                        handleLogin();
                    }}>
                        <input
                            value={playerName ?? ""}
                            onChange={(event) =>
                                handleNameChange(event.target.value)
                            }
                            placeholder={randomName}
                        />
                        <button type="submit">Jetzt spielen</button>
                    </form>
                </div>
            </div>

            <a className="LandingFeatureLink" href="#features">
                Entdecke die Spielmechaniken ↓
            </a>

        </div>

        <div className="LandingFeatures" id="features">

            <div className="LandingFeature">
                <div className="LandingPreview">
                    <video
                        src="/features/feature-1-v1.mp4"
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                    />
                </div>
                <div>
                    <h2>Tickets und Verbindungen</h2>
                    <p>Verwende deine Tickets geschickt und plane deine nächsten Spielzüge. Entdecke das Verkehrsnetz aus Taxi-, Bus- und U-Bahn-Verbindungen.</p>
                </div>
            </div>

            <div className="LandingFeature">
                <div className="LandingPreview">
                    <video
                        src="/features/feature-2-v1.mp4"
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                    />
                </div>
                <div>
                    <h2>Aufdeckung von Mister X</h2>
                    <p>Nutze als Detektiv seine zuletzt bekannte Position und verfolge seine Zughistorie, um ihn einzukesseln und zu fangen.</p>
                </div>
            </div>

            <div className="LandingFeature">
                <div className="LandingPreview">
                    <video
                        src="/features/feature-3-v2.mp4"
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                    />
                </div>
                <div>
                    <h2>Karteneditor</h2>
                    <p>Lade einen beliebigen Kartenabschnitt hoch, setze Knotenpunkte und ziehe Verbindungen. Erstelle damit dein eigenes Spielbrett!</p>
                </div>
            </div>

            <div className="LandingFeature">
                <div className="LandingPreview">
                    <video
                        src="/features/feature-4-v1.mp4"
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                    />
                </div>
                <div>
                    <h2>Raumerstellung und Chat</h2>
                    <p>Erstelle Räume und spiele eine Partie mit bis zu 6 Freunden. Verfolge bereits laufenden Partien mit und tausche dich im Chat aus.</p>
                </div>
            </div>

        </div>
    </div>
}