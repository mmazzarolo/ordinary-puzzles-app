import React, { FC } from "react";
import { observer } from "mobx-react-lite";
import { Home } from "op-home/Home";
import { Game } from "op-game/Game";
import { Intro } from "op-intro/Intro";
import { Tutorial } from "op-tutorial/Tutorial";
import { Message } from "op-message/Message";
import { Success } from "op-success/Success";
import { Stats } from "op-stats/Stats";
import {
  RootStore as BoardStore,
  storesContext as BoardContext,
} from "op-board/store";
import { useCoreStores } from "./store";

// Each lesson initializes and destroys a board. Keep the player's active
// puzzle (including pending undo history) outside that lifecycle.
const tutorialBoard = new BoardStore();

export const Router: FC = observer(function () {
  const { puzzle, router } = useCoreStores();
  if (router.currentRoute === "home") {
    return <Home />;
  } else if (router.currentRoute === "intro") {
    return <Intro />;
  } else if (router.currentRoute === "game") {
    return <Game />;
  } else if (router.currentRoute === "success") {
    return <Success />;
  } else if (router.currentRoute === "stats") {
    return <Stats />;
  } else if (router.currentRoute === "tutorial") {
    if (puzzle.type === "message") {
      return <Message />;
    } else {
      return (
        <BoardContext.Provider value={tutorialBoard}>
          <Tutorial key={puzzle.id} />
        </BoardContext.Provider>
      );
    }
  } else {
    // The checks above are exhaustive, so TypeScript narrows the route to
    // "never" here. String() keeps the guard readable for a value that only a
    // bad runtime state can produce.
    throw new Error(`Invalid route: ${String(router.currentRoute)}`);
  }
});
