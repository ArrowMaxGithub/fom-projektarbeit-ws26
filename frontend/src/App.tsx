import { useEffect, useState } from 'react'
import { io } from 'socket.io-client';
import './App.css'
import Lobby from './components/Lobby.tsx'
import type { GameInfo } from './interfaces.ts';
import InGame from './components/InGame.tsx'
import LandingPage from './components/LandingPage.tsx';
import AccountBarIcon from './assets/icon_search.svg?react'
import { getPlayerColor } from './components/PlayerColors.tsx';
import Editor from './components/Editor.tsx';
import PopupList, { errorPopup, infoPopup, successPopup, warningPopup } from './components/PopupList.tsx';
import type { PopupMessageDate } from './components/PopupMessage.tsx';
import GameRules from './components/GameRules.tsx';
import PrivacyPolicy from './components/PrivacyPolicy.tsx';

export const socket = io(undefined, { autoConnect: false }); // Infer URL from window.location

function App() {
  // React states which are affected by UI event handlers
  const [popupList, setPopupList] = useState<PopupMessageDate[]>([]);
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [playerName, setPlayerName] = useState<string | null>(null);
  const [randomName, setRandomName] = useState<string>(randomDetectiveName());
  const [userId, setUserId] = useState<number | null>(null);
  const [playerId, setPlayerId] = useState<number | null>(null);
  const [rooms, setRooms] = useState<Array<GameInfo>>([]);
  const [current_room, setCurrentRoom] = useState<number | null>(null);
  const [isEditor, setIsEditor] = useState<boolean>(false);
  const [accountBarHeader, setAccountBarHeader] = useState<string>("GeoCatcher");

  function onInfo(msg: string) {
    setPopupList((prev) => [...prev, infoPopup(msg, 4000)]);
    console.log(`${msg}`);
  }

  function onSuccess(msg: string) {
    setPopupList((prev) => [...prev, successPopup(msg, 4000)]);
    console.log(`${msg}`);
  }

  function onWarn(msg: string) {
    setPopupList((prev) => [...prev, warningPopup(msg, 4000)]);
    console.warn(`${msg}`);
  }

  function onError(msg: string) {
    setPopupList((prev) => [...prev, errorPopup(msg, 4000)]);
    console.error(`${msg}`);
  }

  // Define any callbacks to events sent by the server here
  useEffect(() => {
    function onConnect() {
      setIsConnected(true);
    }

    function onDisconnect() {
      onWarn("Verbindung verloren");
      setIsConnected(false);
      setUserId(null);
      setCurrentRoom(null);
    }

    function onLobby(rooms: GameInfo[]) {
      setRooms(rooms.sort((a, b) => a.room_id - b.room_id));
    }

    // Register callbacks in response to specific events
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('error', onError);
    socket.on('lobby', onLobby);

    // And unregister them on teardown
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('error', onError);
      socket.off('lobby', onLobby);
    };
  }, []);

  useEffect(() => {
    if (current_room !== null && !rooms.some(room => room.room_id === current_room)) {
      handleReturnToLobby();
    }
  }, [rooms]);

  // These event handlers are used by the client directly, e.g. as onClick UI handlers
  function handleLogin() {
    setPlayerName((prev) => prev ?? randomName);

    socket.connect();
    // `ack` is the response from the executed server query
    // It will be undefined for a failed query
    socket.emit('login', playerName ?? randomName, (user_id: number) => {
      if (user_id !== undefined) {
        onSuccess("Login erfolgreich");
        setUserId(user_id);
      } else {
        onError("Login fehlgeschlagen");
      }
    });
  }

  function handleLogout() {
    setPlayerId(null);
    setCurrentRoom(null);
    setIsEditor(false);
    socket.emit('logout', userId);
    socket.disconnect();
  }

  function handleNameChange(current: string) {
    setPlayerName(current);
  }

  function handleRoomJoin(room_id: number) {
    if (userId === null) return;

    socket.emit("room_join", userId, room_id, (player_id: number | null) => {
      if (player_id != null) {
        setPlayerId(player_id);
        setCurrentRoom(room_id);
      } else {
        onError("Raum konnte nicht betreten werden");
      }
    });
  }

  function handleRoomCreate() {
    if (userId === null) return;

    console.log(`${playerName} created a new room`);
    socket.emit("room_create", userId, (room_id: number | undefined) => {
      if (room_id !== undefined) {
        handleRoomJoin(room_id);
      } else {
        console.error("Room creation failed");
      }
    });
  }

  function handleRoomDelete(room_id: number) {
    if (userId === null) return;

    console.log(`${playerName} deleted room: ${room_id}`);
    socket.emit("room_delete", userId, room_id);
  }

  function handleReturnToLobby() {
    if (userId === null) return;
    setAccountBarHeader("GeoCatcher");

    if (isEditor) {
      setIsEditor(false);
    }

    if (current_room === null) return;
    socket.emit("room_leave", userId, current_room, (success: boolean) => {
      if (success !== undefined) {
        setPlayerId(null);
        setCurrentRoom(null);
      } else {
        onError("Raum konnte nicht verlassen werden");
      }
    });
  }

  function handleSwitchToEditor() {
    if (current_room !== null) {
      onError("Level-Editor kann nur als der Hauptlobby betreten werden")
      return;
    }

    setIsEditor(true);
    setAccountBarHeader("Map Editor");
  }

  // function handleResetDatabase() {
  //   socket.emit("reset_database")
  // }

  const isLoggedIn = isConnected && userId !== null;

  return <div className="App">

    {/*Landingpage vor dem Login*/}
    <LandingPage active={!isLoggedIn} playerName={playerName!} randomName={randomName} handleNameChange={handleNameChange} handleLogin={handleLogin} />

    {/*Header mit Account-Anzeige nach Login*/}
    {isLoggedIn && (
      <div className="AccountBar">
        <div className="AccountBarLogo">
          <AccountBarIcon className="Clickable" onClick={handleReturnToLobby}></AccountBarIcon>
          <span>{accountBarHeader}</span>
        </div>
        <div className="Account">
          <span>Eingeloggt als: <span style={{ color: getPlayerColor(playerName!) }}>{playerName!}</span></span>
          <button onClick={handleLogout}>Logout</button>
          {/* <button onClick={handleResetDatabase}>Reset database</button> */}
          <GameRules />
          <PrivacyPolicy />
        </div>
      </div>
    )}

    {/*Raumauswahl mit eigenem Chat*/}
    <Lobby
      active={isLoggedIn && current_room === null && !isEditor}
      socket={socket}
      playerName={playerName!}
      rooms={rooms}
      handleRoomJoin={handleRoomJoin}
      handleRoomCreate={handleRoomCreate}
      handleRoomDelete={handleRoomDelete}
      handleSwitchToEditor={handleSwitchToEditor}
      onSuccess={onSuccess}
      onInfo={onInfo}
      onWarn={onWarn}
      onError={onError}
    />

    {/*Map Editor mit eigenem Chat*/}
    <Editor
      active={isLoggedIn && current_room === null && isEditor}
      socket={socket}
      playerName={playerName!}
      onSuccess={onSuccess}
      onInfo={onInfo}
      onWarn={onWarn}
      onError={onError}
    />

    {/*Raum mit eigenem Chat*/}
    <InGame
      active={isLoggedIn && current_room !== null}
      socket={socket}
      playerName={playerName!}
      setAccountBarHeader={setAccountBarHeader}
      gameId={current_room}
      playerId={playerId}
      onSuccess={onSuccess}
      onInfo={onInfo}
      onWarn={onWarn}
      onError={onError}
    />

    <PopupList popupList={popupList} setPopupList={setPopupList}></PopupList>

  </div>
}

export default App

function randomDetectiveName(): string {
  const literaryDetectives = [
    "Holmes",
    "Watson",
    "Poirot",
    "Marple",
    "Marlowe",
    "Dupin",
    "Fletcher",
    "Rockford",
    "Mars",
    "Blanc",
    "Closseau",
    "Blomkvist",
  ];

  const rand = Math.random();
  const randIndex = Math.floor(rand * literaryDetectives.length);
  const randSuffix = Math.floor(rand * 9999).toString().padStart(4, "0");

  return `${literaryDetectives[randIndex]} ${randSuffix}`;
}