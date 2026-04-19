"use client";

import { formatScore } from "@/types";

type Props = {
  username: string;
  firstName: string;
  lastName: string;
  strokes: number;
  par: number;
  totalStrokes: number;
  totalPar: number;
  isCurrentUser: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
  disabled?: boolean;
};

export default function ScoreCard({
  username,
  firstName,
  lastName,
  strokes,
  par,
  totalStrokes,
  totalPar,
  isCurrentUser,
  onIncrement,
  onDecrement,
  disabled,
}: Props) {
  const holeScore = strokes > 0 ? formatScore(strokes, par) : "–";
  const totalScore = totalStrokes > 0 ? formatScore(totalStrokes, totalPar) : "E";

  return (
    <div className={`flex items-center gap-3 py-3 px-4 ${isCurrentUser ? "bg-green-50" : ""}`}>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-sm truncate">
          {firstName} {lastName}
          {isCurrentUser && <span className="ml-1 text-xs text-green-600">(you)</span>}
        </div>
        <div className="text-xs text-gray-500">@{username}</div>
      </div>

      <div className="text-right mr-2">
        <div className="text-xs text-gray-500">Total</div>
        <div
          className={`text-sm font-bold ${
            totalStrokes === 0
              ? "text-gray-400"
              : totalStrokes - totalPar < 0
              ? "text-blue-600"
              : totalStrokes - totalPar > 0
              ? "text-red-500"
              : "text-gray-700"
          }`}
        >
          {totalScore}
        </div>
      </div>

      {isCurrentUser && !disabled ? (
        <div className="flex items-center gap-2">
          <button
            onClick={onDecrement}
            disabled={strokes <= 1}
            className="w-10 h-10 rounded-full bg-gray-100 active:bg-gray-200 flex items-center justify-center text-xl font-bold text-gray-600 disabled:opacity-30 touch-manipulation"
          >
            −
          </button>
          <div className="w-8 text-center">
            <div className="text-lg font-bold">{strokes || "–"}</div>
            <div
              className={`text-xs font-medium ${
                strokes === 0
                  ? "text-gray-400"
                  : strokes - par < 0
                  ? "text-blue-600"
                  : strokes - par > 0
                  ? "text-red-500"
                  : "text-gray-600"
              }`}
            >
              {strokes > 0 ? holeScore : ""}
            </div>
          </div>
          <button
            onClick={onIncrement}
            className="w-10 h-10 rounded-full bg-green-500 active:bg-green-600 flex items-center justify-center text-xl font-bold text-white touch-manipulation"
          >
            +
          </button>
        </div>
      ) : (
        <div className="w-8 text-center">
          <div className="text-lg font-bold text-gray-700">{strokes || "–"}</div>
          <div className="text-xs text-gray-400">{strokes > 0 ? holeScore : ""}</div>
        </div>
      )}
    </div>
  );
}
