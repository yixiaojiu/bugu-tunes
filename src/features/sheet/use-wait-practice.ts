import { useState } from "react";
import type { NoteKey, SheetNote } from "@/features/sheet/notation";

/** 等待模式：只看音序不看节奏，按对当前音才前进。 */
export function useWaitPractice(notes: SheetNote[]) {
  const [nextIndex, setNextIndex] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  /** 最近一次按错的键，界面据此给出提示；按对后清空。 */
  const [wrongKey, setWrongKey] = useState<NoteKey | null>(null);

  function press(key: NoteKey) {
    if (nextIndex === notes.length) {
      return;
    }
    if (key === notes[nextIndex].key) {
      setNextIndex(nextIndex + 1);
      setWrongKey(null);
    } else {
      setMistakes(mistakes + 1);
      setWrongKey(key);
    }
  }

  function restart() {
    setNextIndex(0);
    setMistakes(0);
    setWrongKey(null);
  }

  return {
    nextIndex,
    mistakes,
    wrongKey,
    finished: nextIndex === notes.length,
    press,
    restart,
  };
}
